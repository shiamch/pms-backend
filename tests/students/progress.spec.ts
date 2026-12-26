import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { LessonCompletion } from '../../src/modules/students/lesson-completion.entity'
import {
    createOwner,
    createStudentSession,
    loginAsOwner,
    resetDatabase,
} from '../utils'

describe('Student progress', () => {
    let connection: DataSource
    let ownerCookies: string[]
    let cookies: string[]

    /** Sends a request as the owner. */
    const admin = (method: 'post' | 'patch' | 'delete', path: string) =>
        request(app)[method](`/api/v1/admin${path}`).set('Cookie', ownerCookies)

    /** A course with one section. */
    const seedCourse = async (title: string, status = 'published') => {
        const course = await admin('post', '/courses').send({ title, status })
        const section = await admin(
            'post',
            `/courses/${course.body.id}/sections`,
        ).send({ title: 'Basics' })
        return {
            slug: course.body.slug as string,
            sectionId: section.body.id as number,
        }
    }

    const seedLesson = async (sectionId: number, status = 'published') => {
        const lesson = await admin(
            'post',
            `/course-sections/${sectionId}/lessons`,
        ).send({ title: 'Intro', content: 'Hello', status })
        return lesson.body.id as number
    }

    const completion = (
        method: 'put' | 'delete',
        lessonId: number | string,
        as: string[] = cookies,
    ) =>
        request(app)
            [method](`/api/v1/student/lessons/${lessonId}/completion`)
            .set('Cookie', as)

    const progress = (slug: string, as: string[] = cookies) =>
        request(app)
            .get(`/api/v1/student/courses/${slug}/progress`)
            .set('Cookie', as)

    const rows = () => connection.getRepository(LessonCompletion).count()

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        ownerCookies = (await loginAsOwner()).cookies
        cookies = (await createStudentSession(connection)).cookies
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('returns 401 without a session', async () => {
        const course = await seedCourse('Node')
        const id = await seedLesson(course.sectionId)

        const responses = [
            await completion('put', id, []),
            await completion('delete', id, ['studentSession=unknown']),
            await progress(course.slug, []),
        ]

        expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401])
        expect(responses[0]!.body.errors[0].msg).toBe('Sign in to continue')
        expect(await rows()).toBe(0)
    })

    it('marks a lesson once, however often it is sent', async () => {
        const course = await seedCourse('Node')
        const id = await seedLesson(course.sectionId)

        const first = await completion('put', id)
        const again = await completion('put', id)

        expect([first.statusCode, again.statusCode]).toEqual([204, 204])
        expect(await rows()).toBe(1)
    })

    it('marks a lesson once when sent in parallel', async () => {
        const course = await seedCourse('Node')
        const id = await seedLesson(course.sectionId)

        const responses = await Promise.all(
            [1, 2, 3, 4].map(() => completion('put', id)),
        )

        expect(responses.map((r) => r.statusCode)).toEqual([204, 204, 204, 204])
        expect(await rows()).toBe(1)
    })

    it('unmarks a lesson, also when not completed', async () => {
        const course = await seedCourse('Node')
        const id = await seedLesson(course.sectionId)
        const other = (await createStudentSession(connection)).cookies
        await completion('put', id)
        await completion('put', id, other)

        const removed = await completion('delete', id)
        const again = await completion('delete', id)

        expect([removed.statusCode, again.statusCode]).toEqual([204, 204])
        expect((await progress(course.slug)).body.completedLessonIds).toEqual(
            [],
        )
        expect(
            (await progress(course.slug, other)).body.completedLessonIds,
        ).toEqual([id])
    })

    it('returns 404 for lessons that are not public', async () => {
        const live = await seedCourse('Live')
        const hidden = await seedCourse('Hidden', 'draft')
        const draft = await seedLesson(live.sectionId, 'draft')
        const unlisted = await seedLesson(hidden.sectionId)

        const responses = []
        for (const id of [draft, unlisted, 999]) {
            responses.push(await completion('put', id))
            responses.push(await completion('delete', id))
        }

        expect(responses.map((r) => r.statusCode)).toEqual(Array(6).fill(404))
        expect(await rows()).toBe(0)
    })

    it.each(['abc', '0', '2147483648'])(
        'rejects the lesson id %s',
        async (id) => {
            const response = await completion('put', id)

            expect(response.statusCode).toBe(400)
        },
    )

    it('lists only own completions of published lessons of the course', async () => {
        const node = await seedCourse('Node')
        const react = await seedCourse('React')
        const kept = await seedLesson(node.sectionId)
        const unpublished = await seedLesson(node.sectionId)
        const notDone = await seedLesson(node.sectionId)
        const elsewhere = await seedLesson(react.sectionId)
        const other = (await createStudentSession(connection)).cookies
        for (const id of [kept, unpublished, elsewhere]) {
            await completion('put', id)
        }
        await completion('put', notDone, other)
        await admin('patch', `/lessons/${unpublished}`).send({
            status: 'draft',
        })

        const response = await progress(node.slug)

        expect(response.statusCode).toBe(200)
        expect(response.body).toEqual({ completedLessonIds: [kept] })
    })

    it('returns 404 progress for a draft or unknown course', async () => {
        const hidden = await seedCourse('Hidden', 'draft')

        const draft = await progress(hidden.slug)
        const unknown = await progress('nope')

        expect([draft.statusCode, unknown.statusCode]).toEqual([404, 404])
    })

    it('removes the completions of a lesson only when it is deleted forever', async () => {
        const course = await seedCourse('Node')
        const id = await seedLesson(course.sectionId)
        await completion('put', id)

        await admin('delete', `/lessons/${id}`)
        expect(await rows()).toBe(1)

        await admin('delete', `/trash/lesson/${id}`)
        expect(await rows()).toBe(0)
    })
})
