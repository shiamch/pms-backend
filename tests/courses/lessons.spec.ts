import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { LessonService } from '../../src/modules/courses/lesson.service'
import { Lesson } from '../../src/modules/courses/lesson.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

const VIDEO_URL = 'https://youtu.be/dQw4w9WgXcQ'

/** A text of `count` words. */
const words = (count: number) => Array(count).fill('word').join(' ')

describe('Lessons', () => {
    let connection: DataSource
    let cookies: string[]

    /** Sends a request as the owner. */
    const admin = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
        request(app)[method](`/api/v1/admin${path}`).set('Cookie', cookies)

    /** A course with one section. */
    const seedCourse = async (title: string, status = 'published') => {
        const course = await admin('post', '/courses').send({ title, status })
        const section = await admin(
            'post',
            `/courses/${course.body.id}/sections`,
        ).send({ title: 'Basics' })
        return {
            id: course.body.id as number,
            slug: course.body.slug as string,
            sectionId: section.body.id as number,
        }
    }

    /** Creates a lesson through the admin API. */
    const createLesson = (
        sectionId: number,
        body: Record<string, unknown> = {},
    ) =>
        admin('post', `/course-sections/${sectionId}/lessons`).send({
            title: 'Intro',
            content: 'Hello',
            ...body,
        })

    const patchLesson = (id: number, body: Record<string, unknown>) =>
        admin('patch', `/lessons/${id}`).send(body)

    const readLesson = (courseSlug: string, lessonSlug: string) =>
        request(app).get(`/api/v1/courses/${courseSlug}/lessons/${lessonSlug}`)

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
            const { sectionId } = await seedCourse('Node')
            const { body } = await createLesson(sectionId)

            const responses = [
                await request(app)
                    .post(`/api/v1/admin/course-sections/${sectionId}/lessons`)
                    .send({ title: 'x', content: 'x' }),
                await request(app).get(`/api/v1/admin/lessons/${body.id}`),
                await request(app).patch(`/api/v1/admin/lessons/${body.id}`),
                await request(app).delete(`/api/v1/admin/lessons/${body.id}`),
            ]

            expect(responses.map((r) => r.statusCode)).toEqual([
                401, 401, 401, 401,
            ])
            expect(await connection.getRepository(Lesson).count()).toBe(1)
        })

        it('create a draft at the end of its section', async () => {
            const course = await seedCourse('Node')

            const first = await createLesson(course.sectionId, {
                title: 'আমার পাঠ',
                content: words(401),
                youtubeUrl: VIDEO_URL,
            })
            const second = await createLesson(course.sectionId)

            expect(first.statusCode).toBe(201)
            expect(first.body).toMatchObject({
                courseId: course.id,
                sectionId: course.sectionId,
                title: 'আমার পাঠ',
                slug: 'আমার-পাঠ',
                content: words(401),
                youtubeVideoId: 'dQw4w9WgXcQ',
                readingMinutes: 3,
                status: 'draft',
                position: 1,
                publishedAt: null,
            })
            expect(second.body).toMatchObject({
                position: 2,
                youtubeVideoId: null,
                readingMinutes: 1,
            })
        })

        it('suffix a slug only within the same course', async () => {
            const node = await seedCourse('Node')
            const react = await seedCourse('React')

            await createLesson(node.sectionId)
            const same = await createLesson(node.sectionId)
            const other = await createLesson(react.sectionId)

            expect(same.body.slug).toBe('intro-2')
            expect(other.body.slug).toBe('intro')
        })

        it('give lessons created at once their own slug and position', async () => {
            const course = await seedCourse('Node')

            const responses = await Promise.all(
                [1, 2, 3, 4].map(() => createLesson(course.sectionId)),
            )

            expect(responses.map((r) => r.statusCode)).toEqual([
                201, 201, 201, 201,
            ])
            expect(responses.map((r) => r.body.position).sort()).toEqual([
                1, 2, 3, 4,
            ])
            expect(new Set(responses.map((r) => r.body.slug)).size).toBe(4)
        })

        it('return 404 for a missing section or lesson', async () => {
            const create = await createLesson(999)
            const get = await admin('get', '/lessons/999')
            const patch = await patchLesson(999, { title: 'x' })
            const remove = await admin('delete', '/lessons/999')

            expect(
                [create, get, patch, remove].map((r) => r.statusCode),
            ).toEqual([404, 404, 404, 404])
        })

        it.each([
            ['title', { title: '' }],
            ['title', { title: 'a'.repeat(201) }],
            ['content', { content: undefined }],
            ['slug', { slug: 'no spaces' }],
            ['status', { status: 'archived' }],
            ['youtubeUrl', { youtubeUrl: 'https://vimeo.com/1' }],
            ['youtubeUrl', { youtubeUrl: '' }],
        ])('reject an invalid %s on create', async (field, body) => {
            const course = await seedCourse('Node')

            const response = await createLesson(course.sectionId, body)

            expect(response.statusCode).toBe(400)
            expect(
                response.body.errors.map((e: { path: string }) => e.path),
            ).toContain(field)
        })

        it('update only the given fields', async () => {
            const course = await seedCourse('Node')
            const { body } = await createLesson(course.sectionId, {
                youtubeUrl: VIDEO_URL,
            })

            const rewritten = await patchLesson(body.id, {
                content: words(450),
            })
            const cleared = await patchLesson(body.id, { youtubeUrl: null })
            const bad = await patchLesson(body.id, { youtubeUrl: 'nope' })
            const stored = await admin('get', `/lessons/${body.id}`)

            expect(rewritten.body).toMatchObject({
                title: 'Intro',
                slug: 'intro',
                content: words(450),
                readingMinutes: 3,
                youtubeVideoId: 'dQw4w9WgXcQ',
            })
            expect(cleared.body).toMatchObject({
                youtubeVideoId: null,
                content: words(450),
            })
            expect(bad.statusCode).toBe(400)
            expect(stored.body).toEqual(cleared.body)
        })

        it('keep a changed slug unique in the course', async () => {
            const course = await seedCourse('Node')
            await createLesson(course.sectionId)
            const { body } = await createLesson(course.sectionId, {
                title: 'Next',
            })

            const taken = await patchLesson(body.id, { slug: 'intro' })
            const same = await patchLesson(body.id, { slug: 'intro-2' })

            expect(taken.body.slug).toBe('intro-2')
            expect(same.body.slug).toBe('intro-2')
        })

        it('keep the first publishedAt when published again', async () => {
            const course = await seedCourse('Node')
            const { body } = await createLesson(course.sectionId)

            const published = await patchLesson(body.id, {
                status: 'published',
            })
            await patchLesson(body.id, { status: 'draft' })
            const again = await patchLesson(body.id, { status: 'published' })

            expect(published.body.publishedAt).not.toBeNull()
            expect(again.body.publishedAt).toBe(published.body.publishedAt)
        })

        it('delete a lesson', async () => {
            const course = await seedCourse('Node')
            const { body } = await createLesson(course.sectionId)

            const removed = await admin('delete', `/lessons/${body.id}`)

            expect(removed.statusCode).toBe(204)
            expect(await connection.getRepository(Lesson).count()).toBe(0)
        })
    })

    describe('public lesson', () => {
        it('returns the content without admin fields', async () => {
            const course = await seedCourse('Node')
            await createLesson(course.sectionId, {
                status: 'published',
                youtubeUrl: VIDEO_URL,
            })

            const response = await readLesson(course.slug, 'intro')

            expect(response.statusCode).toBe(200)
            expect(response.body).toEqual({
                id: expect.any(Number),
                title: 'Intro',
                slug: 'intro',
                content: 'Hello',
                youtubeVideoId: 'dQw4w9WgXcQ',
                readingMinutes: 1,
                publishedAt: expect.any(String),
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
            })
        })

        it('is 404 unless the lesson and its course are published', async () => {
            const live = await seedCourse('Live')
            const hidden = await seedCourse('Hidden', 'draft')
            await createLesson(live.sectionId, { title: 'Draft' })
            await createLesson(hidden.sectionId, { status: 'published' })

            const draftLesson = await readLesson(live.slug, 'draft')
            const draftCourse = await readLesson(hidden.slug, 'intro')

            expect([draftLesson, draftCourse].map((r) => r.statusCode)).toEqual(
                [404, 404],
            )
        })

        it('is served only under its own course', async () => {
            const live = await seedCourse('Live')
            const other = await seedCourse('Other')
            await createLesson(other.sectionId, {
                title: 'Elsewhere',
                status: 'published',
            })

            const own = await readLesson(other.slug, 'elsewhere')
            const foreign = await readLesson(live.slug, 'elsewhere')

            expect(own.statusCode).toBe(200)
            expect(foreign.statusCode).toBe(404)
        })

        it('can be looked up by id only when public', async () => {
            const service = new LessonService(connection)
            const live = await seedCourse('Live')
            const hidden = await seedCourse('Hidden', 'draft')
            const published = { status: 'published' }
            const shown = await createLesson(live.sectionId, published)
            const draft = await createLesson(live.sectionId)
            const unlisted = await createLesson(hidden.sectionId, published)

            expect(await service.findPublicById(shown.body.id)).toEqual({
                id: shown.body.id,
                courseId: live.id,
            })
            expect(await service.findPublicById(draft.body.id)).toBeNull()
            expect(await service.findPublicById(unlisted.body.id)).toBeNull()
        })
    })
})
