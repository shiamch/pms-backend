import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { Lesson } from '../../src/modules/courses/lesson.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Bulk lesson actions', () => {
    let connection: DataSource
    let cookies: string[]

    /** Sends a request as the owner. */
    const admin = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
        request(app)[method](`/api/v1/admin${path}`).set('Cookie', cookies)

    /** A course with one section and draft lessons with these contents. */
    const seed = async (...contents: string[]) => {
        const course = await admin('post', '/courses').send({ title: 'Node' })
        const courseId = course.body.id as number
        const section = await admin(
            'post',
            `/courses/${courseId}/sections`,
        ).send({ title: 'One' })
        const ids: number[] = []
        for (const [index, content] of contents.entries()) {
            const lesson = await admin(
                'post',
                `/course-sections/${section.body.id}/lessons`,
            ).send({ title: `Lesson ${index + 1}`, content })
            ids.push(lesson.body.id)
        }
        return { courseId, ids }
    }

    const bulk = (courseId: number, action: string, lessonIds: unknown) =>
        admin('post', `/courses/${courseId}/lessons/bulk`).send({
            action,
            lessonIds,
        })

    const stored = () =>
        connection.getRepository(Lesson).find({ order: { id: 'ASC' } })

    const statuses = async () => (await stored()).map(({ status }) => status)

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
        const { courseId, ids } = await seed('x')
        const response = await request(app)
            .post(`/api/v1/admin/courses/${courseId}/lessons/bulk`)
            .send({ action: 'publish', lessonIds: ids })
        expect(response.statusCode).toBe(401)
    })

    it('publishes and unpublishes the given lessons only', async () => {
        const { courseId, ids } = await seed('x', 'x', 'x')
        const [first = 0, second = 0] = ids

        const response = await bulk(courseId, 'publish', [first, second, first])
        expect(response.statusCode).toBe(200)
        expect(response.body.sections[0].lessons).toMatchObject([
            { id: first, status: 'published' },
            { id: second, status: 'published' },
            { status: 'draft' },
        ])
        const published = (await stored())[0]?.publishedAt
        expect(published).toBeInstanceOf(Date)

        await bulk(courseId, 'unpublish', [first])
        expect(await statuses()).toEqual(['draft', 'published', 'draft'])
        await bulk(courseId, 'publish', [first])
        expect((await stored())[0]?.publishedAt).toEqual(published)
    })

    it('leaves lessons that already have the status alone', async () => {
        const { courseId, ids } = await seed('x', 'x')
        await bulk(courseId, 'publish', [ids[0]])
        const [before] = await stored()

        await bulk(courseId, 'publish', ids)

        const [first, second] = await stored()
        expect(first?.updatedAt).toEqual(before?.updatedAt)
        expect(second?.status).toBe('published')
    })

    it('publishes nothing if one lesson is blank, and names it', async () => {
        const { courseId, ids } = await seed('x', ' ', '')

        const response = await bulk(courseId, 'publish', ids)

        expect(response.statusCode).toBe(400)
        expect(response.body.errors[0].msg).toBe(
            'Add some text or a video before publishing: “Lesson 2”, “Lesson 3”.',
        )
        expect(await statuses()).toEqual(['draft', 'draft', 'draft'])
    })

    it('publishes a lesson that has only a video', async () => {
        const { courseId, ids } = await seed('')
        await admin('patch', `/lessons/${ids[0]}`).send({
            youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
        })
        expect((await bulk(courseId, 'publish', ids)).statusCode).toBe(200)
    })

    it('moves lessons to the trash, one row each', async () => {
        const { courseId, ids } = await seed('x', 'x', 'x')

        const response = await bulk(courseId, 'trash', ids.slice(0, 2))

        expect(response.body.sections[0].lessons).toMatchObject([
            { id: ids[2] },
        ])
        const trash = await admin('get', '/trash')
        expect(trash.body.data).toMatchObject([
            { type: 'lesson', id: ids[0] },
            { type: 'lesson', id: ids[1] },
        ])
        await admin('post', `/trash/lesson/${ids[1]}/restore`)
        expect((await stored()).map(({ id }) => id)).toEqual(ids.slice(1))
    })

    it('changes nothing if a lesson is not in the outline', async () => {
        const { courseId, ids } = await seed('x', 'x')
        const [first, trashed] = ids
        const other = await seed('x')
        await admin('delete', `/lessons/${trashed}`)

        for (const id of [trashed, other.ids[0], 999]) {
            for (const action of ['publish', 'trash']) {
                const response = await bulk(courseId, action, [first, id])
                expect(response.statusCode).toBe(409)
            }
        }
        expect(await statuses()).toEqual(['draft', 'draft'])
    })

    it('rejects a bad request and a missing course', async () => {
        const { courseId, ids } = await seed('x')
        const responses = [
            await bulk(courseId, 'delete', ids),
            await bulk(courseId, 'publish', []),
            await bulk(courseId, 'publish', ['x']),
            await bulk(courseId, 'publish', undefined),
            await bulk(999, 'publish', ids),
        ]
        expect(responses.map((r) => r.statusCode)).toEqual([
            400, 400, 400, 400, 404,
        ])
    })
})
