import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { CourseSection } from '../../src/modules/courses/course-section.entity'
import { Lesson } from '../../src/modules/courses/lesson.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

interface Outline {
    sections: { id: number; lessonIds: number[] }[]
}

interface Section {
    id: number
    title: string
    position: number
    lessons: { id: number; position: number }[]
}

describe('Course outline', () => {
    let connection: DataSource
    let cookies: string[]

    /** Sends a request as the owner. */
    const admin = (
        method: 'get' | 'post' | 'patch' | 'put' | 'delete',
        path: string,
    ) => request(app)[method](`/api/v1/admin${path}`).set('Cookie', cookies)

    const createCourse = async (title: string): Promise<number> =>
        (await admin('post', '/courses').send({ title })).body.id

    const addSection = (courseId: number, title: string) =>
        admin('post', `/courses/${courseId}/sections`).send({ title })

    const addLesson = async (
        sectionId: number,
        title: string,
    ): Promise<number> =>
        (
            await admin('post', `/course-sections/${sectionId}/lessons`).send({
                title,
                content: 'x',
            })
        ).body.id

    const sectionsOf = async (courseId: number): Promise<Section[]> =>
        (await admin('get', `/courses/${courseId}`)).body.sections

    const saveOutline = (courseId: number, body: unknown) =>
        admin('put', `/courses/${courseId}/outline`).send(body as object)

    /** Sections "One" (lessons a, b) and "Two" (lesson c). */
    const seed = async () => {
        const courseId = await createCourse('Node')
        const one: number = (await addSection(courseId, 'One')).body.id
        const two: number = (await addSection(courseId, 'Two')).body.id
        const a = await addLesson(one, 'a')
        const b = await addLesson(one, 'b')
        const c = await addLesson(two, 'c')
        const outline: Outline = {
            sections: [
                { id: one, lessonIds: [a, b] },
                { id: two, lessonIds: [c] },
            ],
        }
        return { courseId, one, two, a, b, c, outline }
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

    it('returns 401 for visitors', async () => {
        const { courseId, one, outline } = await seed()

        const responses = [
            await request(app)
                .post(`/api/v1/admin/courses/${courseId}/sections`)
                .send({ title: 'x' }),
            await request(app)
                .put(`/api/v1/admin/courses/${courseId}/outline`)
                .send(outline),
            await request(app).patch(`/api/v1/admin/course-sections/${one}`),
            await request(app).delete(`/api/v1/admin/course-sections/${one}`),
        ]

        expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401, 401])
    })

    describe('sections', () => {
        it('are appended in order', async () => {
            const courseId = await createCourse('Node')

            const first = await addSection(courseId, ' One ')
            await addSection(courseId, 'Two')

            expect(first.statusCode).toBe(201)
            expect(first.body).toEqual({
                id: expect.any(Number),
                title: 'One',
                position: 1,
                lessons: [],
            })
            expect(await sectionsOf(courseId)).toMatchObject([
                { title: 'One', position: 1 },
                { title: 'Two', position: 2 },
            ])
        })

        it('are renamed, keeping their lessons', async () => {
            const { one, a, b } = await seed()

            const response = await admin(
                'patch',
                `/course-sections/${one}`,
            ).send({ title: 'Start' })

            expect(response.statusCode).toBe(200)
            expect(response.body).toMatchObject({
                title: 'Start',
                position: 1,
                lessons: [{ id: a }, { id: b }],
            })
        })

        it('go to the trash with their lessons', async () => {
            const { one, c } = await seed()

            const removed = await admin('delete', `/course-sections/${one}`)
            const again = await admin('delete', `/course-sections/${one}`)

            expect(removed.statusCode).toBe(204)
            expect(again.statusCode).toBe(404)
            const lessons = await connection.getRepository(Lesson).find()
            expect(lessons.map((lesson) => lesson.id)).toEqual([c])
        })

        it('return 404 for a missing course or section', async () => {
            const add = await addSection(999, 'x')
            const rename = await admin('patch', '/course-sections/999').send({
                title: 'x',
            })
            const save = await saveOutline(999, { sections: [] })

            expect([add, rename, save].map((r) => r.statusCode)).toEqual([
                404, 404, 404,
            ])
        })

        it('need a title', async () => {
            const { courseId, one } = await seed()

            const add = await addSection(courseId, '  ')
            const rename = await admin('patch', `/course-sections/${one}`).send(
                {},
            )

            expect([add, rename].map((r) => r.statusCode)).toEqual([400, 400])
        })
    })

    describe('saving the outline', () => {
        it('reorders sections and lessons and moves lessons', async () => {
            const { courseId, one, two, a, b, c } = await seed()
            const before = await connection
                .getRepository(Lesson)
                .findOneByOrFail({ id: a })

            const response = await saveOutline(courseId, {
                sections: [
                    { id: two, lessonIds: [a, c] },
                    { id: one, lessonIds: [b] },
                ],
            })

            const expected = [
                {
                    id: two,
                    position: 1,
                    lessons: [
                        { id: a, position: 1 },
                        { id: c, position: 2 },
                    ],
                },
                { id: one, position: 2, lessons: [{ id: b, position: 1 }] },
            ]
            expect(response.statusCode).toBe(200)
            expect(response.body.sections).toMatchObject(expected)
            expect(await sectionsOf(courseId)).toMatchObject(expected)
            const moved = await connection
                .getRepository(Lesson)
                .findOneByOrFail({ id: a })
            expect(moved).toMatchObject({ sectionId: two, courseId })
            // Reordering is not an edit of the lesson.
            expect(moved.updatedAt).toEqual(before.updatedAt)
        })

        it('can empty a section', async () => {
            const { courseId, one, two, a, b, c } = await seed()

            const response = await saveOutline(courseId, {
                sections: [
                    { id: one, lessonIds: [] },
                    { id: two, lessonIds: [a, b, c] },
                ],
            })

            expect(response.statusCode).toBe(200)
            expect(response.body.sections[0].lessons).toEqual([])
        })

        type Seed = Awaited<ReturnType<typeof seed>> & {
            foreignSection: number
            foreignLesson: number
        }

        it.each<[string, (s: Seed) => Outline['sections']]>([
            [
                'a missing lesson',
                ({ one, two, a, c }) => [
                    { id: one, lessonIds: [a] },
                    { id: two, lessonIds: [c] },
                ],
            ],
            [
                'a missing section',
                ({ one, a, b, c }) => [{ id: one, lessonIds: [c, b, a] }],
            ],
            [
                'a duplicate lesson',
                ({ one, two, a, b, c }) => [
                    { id: two, lessonIds: [c, a] },
                    { id: one, lessonIds: [a, b] },
                ],
            ],
            [
                'a lesson listed instead of another',
                ({ one, two, a, c }) => [
                    { id: two, lessonIds: [c] },
                    { id: one, lessonIds: [a, a] },
                ],
            ],
            [
                'a duplicate section',
                ({ one, a, b, c }) => [
                    { id: one, lessonIds: [b, a, c] },
                    { id: one, lessonIds: [] },
                ],
            ],
            [
                'a section of another course',
                ({ one, two, a, b, c, foreignSection }) => [
                    { id: two, lessonIds: [c] },
                    { id: one, lessonIds: [b, a] },
                    { id: foreignSection, lessonIds: [] },
                ],
            ],
            [
                'a lesson of another course',
                ({ one, two, a, b, c, foreignLesson }) => [
                    { id: two, lessonIds: [c, foreignLesson] },
                    { id: one, lessonIds: [b, a] },
                ],
            ],
        ])('is rejected with %s', async (_case, build) => {
            const seeded = await seed()
            const other = await createCourse('Other')
            const foreignSection: number = (await addSection(other, 'x')).body
                .id
            const foreignLesson = await addLesson(foreignSection, 'x')
            const before = await sectionsOf(seeded.courseId)

            const response = await saveOutline(seeded.courseId, {
                sections: build({ ...seeded, foreignSection, foreignLesson }),
            })

            expect(response.statusCode).toBe(409)
            expect(response.body.errors[0].msg).toBe(
                'The outline changed. Reload and try again.',
            )
            expect(await sectionsOf(seeded.courseId)).toEqual(before)
            expect(
                await connection
                    .getRepository(Lesson)
                    .findOneByOrFail({ id: foreignLesson }),
            ).toMatchObject({ courseId: other, sectionId: foreignSection })
            expect(
                await connection
                    .getRepository(CourseSection)
                    .findOneByOrFail({ id: foreignSection }),
            ).toMatchObject({ courseId: other, position: 1 })
        })

        it('is rejected from a stale tab', async () => {
            const { courseId, one, outline } = await seed()
            const added = await addLesson(one, 'new')

            const response = await saveOutline(courseId, outline)

            expect(response.statusCode).toBe(409)
            expect(
                await connection.getRepository(Lesson).findOneBy({ id: added }),
            ).toMatchObject({ sectionId: one, position: 3 })
        })

        it.each([
            {},
            { sections: 'x' },
            { sections: [{ lessonIds: [] }] },
            { sections: [{ id: 1 }] },
            { sections: [{ id: 1, lessonIds: ['x'] }] },
        ])('rejects the body %j', async (body) => {
            const { courseId } = await seed()

            const response = await saveOutline(courseId, body)

            expect(response.statusCode).toBe(400)
        })
    })
})
