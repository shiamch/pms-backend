import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { CourseSection } from '../../src/modules/courses/course-section.entity'
import { Course } from '../../src/modules/courses/course.entity'
import { Lesson } from '../../src/modules/courses/lesson.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Courses', () => {
    let connection: DataSource
    let cookies: string[]

    /** Creates a course through the admin API. */
    const createCourse = (body: Record<string, unknown>) =>
        request(app)
            .post('/api/v1/admin/courses')
            .set('Cookie', cookies)
            .send(body)

    /** Updates a course through the admin API. */
    const patchCourse = (id: number, body: Record<string, unknown>) =>
        request(app)
            .patch(`/api/v1/admin/courses/${id}`)
            .set('Cookie', cookies)
            .send(body)

    /** Inserts a section directly; there is no section endpoint yet. */
    const addSection = (courseId: number, title: string, position: number) =>
        connection
            .getRepository(CourseSection)
            .save({ courseId, title, position })

    /** Inserts a lesson directly; there is no lesson endpoint yet. */
    const addLesson = (
        section: CourseSection,
        values: Partial<Lesson> & { slug: string },
    ) =>
        connection.getRepository(Lesson).save({
            courseId: section.courseId,
            sectionId: section.id,
            title: values.slug,
            content: 'secret lesson body',
            readingMinutes: 1,
            position: 1,
            ...values,
        })

    /** A published course with one public and one draft lesson, plus a draft-only section. */
    const seedOutline = async () => {
        const { body } = await createCourse({
            title: 'Outline',
            status: 'published',
        })
        const basics = await addSection(body.id, 'Basics', 1)
        const later = await addSection(body.id, 'Later', 2)
        await addLesson(basics, {
            slug: 'live',
            status: 'published',
            readingMinutes: 2,
            youtubeVideoId: 'dQw4w9WgXcQ',
        })
        await addLesson(later, { slug: 'hidden', readingMinutes: 5 })
        return body as { id: number; slug: string }
    }

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies
    })

    afterAll(async () => {
        await connection.destroy()
    })

    describe('admin routes', () => {
        it('return 401 for visitors', async () => {
            const list = await request(app).get('/api/v1/admin/courses')
            const create = await request(app)
                .post('/api/v1/admin/courses')
                .send({ title: 'x' })

            expect(list.statusCode).toBe(401)
            expect(create.statusCode).toBe(401)
            expect(await connection.getRepository(Course).count()).toBe(0)
        })

        it('create a draft with a unique Bangla slug and an empty outline', async () => {
            const first = await createCourse({ title: 'আমার কোর্স' })
            const second = await createCourse({ title: 'আমার কোর্স' })

            expect(first.statusCode).toBe(201)
            expect(first.body).toMatchObject({
                status: 'draft',
                slug: 'আমার-কোর্স',
                publishedAt: null,
                sections: [],
                lessonCount: 0,
                totalMinutes: 0,
            })
            expect(second.body.slug).toBe('আমার-কোর্স-2')
        })

        it.each([
            ['title', {}],
            ['title', { title: 'a'.repeat(201) }],
            ['status', { title: 'x', status: 'archived' }],
            ['excerpt', { title: 'x', excerpt: 'a'.repeat(501) }],
            [
                'coverImageUrl',
                { title: 'x', coverImageUrl: 'javascript:alert(1)' },
            ],
            [
                'coverImageUrl',
                { title: 'x', coverImageUrl: 'http://example.com/a.png' },
            ],
        ])('reject an invalid %s', async (field, body) => {
            const response = await createCourse(body)

            expect(response.statusCode).toBe(400)
            const fields = response.body.errors.map(
                (e: { path: string }) => e.path,
            )
            expect(fields).toContain(field)
        })

        it('save and clear the optional fields', async () => {
            const created = await createCourse({
                title: 'x',
                excerpt: 'short',
                description: '# Long',
                coverImageUrl: 'https://example.com/a.png',
            })
            const renamed = await patchCourse(created.body.id, { title: 'y' })
            const cleared = await patchCourse(created.body.id, {
                excerpt: null,
                description: null,
                coverImageUrl: null,
            })

            expect(created.body).toMatchObject({
                excerpt: 'short',
                description: '# Long',
                coverImageUrl: 'https://example.com/a.png',
            })
            expect(renamed.body).toMatchObject({
                title: 'y',
                slug: 'x',
                excerpt: 'short',
                description: '# Long',
                coverImageUrl: 'https://example.com/a.png',
                status: 'draft',
            })
            expect(cleared.body).toMatchObject({
                excerpt: null,
                description: null,
                coverImageUrl: null,
            })
        })

        it('keep the first publishedAt when published again', async () => {
            const { body } = await createCourse({ title: 'Soon' })

            const published = await patchCourse(body.id, {
                status: 'published',
            })
            await patchCourse(body.id, { status: 'draft' })
            const again = await patchCourse(body.id, { status: 'published' })

            expect(published.body.publishedAt).not.toBeNull()
            expect(again.body.publishedAt).toBe(published.body.publishedAt)
        })

        describe('with expectedUpdatedAt', () => {
            const readCourse = (id: number) =>
                request(app)
                    .get(`/api/v1/admin/courses/${id}`)
                    .set('Cookie', cookies)

            it('save again and again from the returned version', async () => {
                const { body } = await createCourse({ title: 'Node' })
                let expectedUpdatedAt = body.updatedAt

                for (const description of ['One', 'Two', 'Three']) {
                    const saved = await patchCourse(body.id, {
                        description,
                        expectedUpdatedAt,
                    })
                    expect(saved.statusCode).toBe(200)
                    expect((await readCourse(body.id)).body).toEqual(saved.body)
                    expect(saved.body.updatedAt).not.toBe(expectedUpdatedAt)
                    expectedUpdatedAt = saved.body.updatedAt
                }
            })

            it('answer 409 to an older version and change nothing', async () => {
                const { body } = await createCourse({ title: 'Node' })
                const newer = await patchCourse(body.id, {
                    description: 'Newer',
                })

                const late = await patchCourse(body.id, {
                    title: 'Late',
                    description: 'Older',
                    expectedUpdatedAt: body.updatedAt,
                })

                expect(late.statusCode).toBe(409)
                expect(late.body.errors).toMatchObject([
                    {
                        msg: 'This changed elsewhere since you opened it.',
                        location: 'server',
                    },
                ])
                expect((await readCourse(body.id)).body).toEqual(newer.body)
            })

            it('let only one of two saves at once through', async () => {
                const { body } = await createCourse({ title: 'Node' })

                const responses = await Promise.all(
                    ['A', 'B'].map((description) =>
                        patchCourse(body.id, {
                            description,
                            expectedUpdatedAt: body.updatedAt,
                        }),
                    ),
                )

                expect(responses.map((r) => r.statusCode).sort()).toEqual([
                    200, 409,
                ])
            })

            it('reject an invalid date', async () => {
                const { body } = await createCourse({ title: 'Node' })

                const response = await patchCourse(body.id, {
                    title: 'x',
                    expectedUpdatedAt: 'yesterday',
                })

                expect(response.statusCode).toBe(400)
                expect(response.body.errors[0].path).toBe('expectedUpdatedAt')
            })

            it('is not a change by itself', async () => {
                const { body } = await createCourse({ title: 'Node' })

                const response = await patchCourse(body.id, {
                    expectedUpdatedAt: body.updatedAt,
                })

                expect(response.statusCode).toBe(200)
                expect(response.body).toEqual(body)
            })

            it('still matches after the outline changed', async () => {
                const { body } = await createCourse({ title: 'Node' })
                const first = await addSection(body.id, 'Basics', 1)
                const second = await addSection(body.id, 'Later', 2)
                await request(app)
                    .put(`/api/v1/admin/courses/${body.id}/outline`)
                    .set('Cookie', cookies)
                    .send({
                        sections: [
                            { id: second.id, lessonIds: [] },
                            { id: first.id, lessonIds: [] },
                        ],
                    })
                    .expect(200)

                const response = await patchCourse(body.id, {
                    title: 'Node 2',
                    expectedUpdatedAt: body.updatedAt,
                })

                expect(response.statusCode).toBe(200)
            })
        })

        it('list drafts too, without descriptions, filterable by status', async () => {
            await createCourse({ title: 'Draft', description: 'long' })
            await createCourse({ title: 'Live', status: 'published' })

            const all = await request(app)
                .get('/api/v1/admin/courses')
                .set('Cookie', cookies)
            const drafts = await request(app)
                .get('/api/v1/admin/courses?status=draft')
                .set('Cookie', cookies)

            expect(all.body.total).toBe(2)
            expect(all.body.data[0]).not.toHaveProperty('description')
            expect(drafts.body.total).toBe(1)
            expect(drafts.body.data[0].title).toBe('Draft')
        })

        it('show drafts in the outline and counts', async () => {
            const course = await seedOutline()

            const detail = await request(app)
                .get(`/api/v1/admin/courses/${course.id}`)
                .set('Cookie', cookies)
            const list = await request(app)
                .get('/api/v1/admin/courses')
                .set('Cookie', cookies)

            expect(detail.body).toMatchObject({
                lessonCount: 2,
                totalMinutes: 7,
            })
            expect(list.body.data[0]).toMatchObject({
                lessonCount: 2,
                totalMinutes: 7,
            })
            expect(detail.body.sections).toMatchObject([
                { title: 'Basics', lessons: [{ slug: 'live' }] },
                { title: 'Later', lessons: [{ slug: 'hidden' }] },
            ])
        })

        it('move a course with its sections and lessons to the trash', async () => {
            const course = await seedOutline()
            const remove = () =>
                request(app)
                    .delete(`/api/v1/admin/courses/${course.id}`)
                    .set('Cookie', cookies)

            const removed = await remove()
            const again = await remove()

            expect(removed.statusCode).toBe(204)
            expect(again.statusCode).toBe(404)
            expect(await connection.getRepository(CourseSection).count()).toBe(
                0,
            )
            expect(await connection.getRepository(Lesson).count()).toBe(0)
        })
    })

    describe('public routes', () => {
        it('never show a draft course', async () => {
            await createCourse({ title: 'Secret' })

            const list = await request(app).get('/api/v1/courses?status=draft')
            const bySlug = await request(app).get('/api/v1/courses/secret')

            expect(list.body).toMatchObject({ total: 0, data: [] })
            expect(bySlug.statusCode).toBe(404)
        })

        it('list newest published first and search with q', async () => {
            const older = await createCourse({ title: 'Node basics' })
            await createCourse({
                title: 'React',
                excerpt: 'with node',
                status: 'published',
            })
            await patchCourse(older.body.id, { status: 'published' })
            await createCourse({ title: 'Go', status: 'published' })

            const all = await request(app).get('/api/v1/courses')
            const found = await request(app).get('/api/v1/courses?q=NODE')
            const titles = (response: request.Response) =>
                response.body.data.map((c: { title: string }) => c.title)

            expect(titles(all)).toEqual(['Go', 'Node basics', 'React'])
            expect(titles(found)).toEqual(['Node basics', 'React'])
        })

        it('leave draft lessons out of the outline and counts', async () => {
            const course = await seedOutline()

            const detail = await request(app).get(
                `/api/v1/courses/${course.slug}`,
            )
            const list = await request(app).get('/api/v1/courses')

            expect(detail.statusCode).toBe(200)
            expect(detail.body).toMatchObject({
                lessonCount: 1,
                totalMinutes: 2,
            })
            expect(list.body.data[0]).toMatchObject({
                lessonCount: 1,
                totalMinutes: 2,
            })
            expect(detail.body.sections).toEqual([
                {
                    id: expect.any(Number),
                    title: 'Basics',
                    position: 1,
                    lessons: [
                        {
                            id: expect.any(Number),
                            title: 'live',
                            slug: 'live',
                            readingMinutes: 2,
                            status: 'published',
                            position: 1,
                            hasVideo: true,
                        },
                    ],
                },
            ])
        })
    })
})
