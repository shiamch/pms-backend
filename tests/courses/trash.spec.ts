import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { CourseSection } from '../../src/modules/courses/course-section.entity'
import { Course } from '../../src/modules/courses/course.entity'
import { Lesson } from '../../src/modules/courses/lesson.entity'
import { LessonCompletion } from '../../src/modules/students/lesson-completion.entity'
import {
    createOwner,
    createStudentSession,
    loginAsOwner,
    resetDatabase,
} from '../utils'

describe('Course trash', () => {
    let connection: DataSource
    let cookies: string[]
    let studentCookies: string[]

    /** Sends a request as the owner. */
    const admin = (
        method: 'get' | 'post' | 'patch' | 'put' | 'delete',
        path: string,
    ) => request(app)[method](`/api/v1/admin${path}`).set('Cookie', cookies)

    const visitor = (path: string) => request(app).get(`/api/v1${path}`)

    const complete = (lessonId: number) =>
        request(app)
            .put(`/api/v1/student/lessons/${lessonId}/completion`)
            .set('Cookie', studentCookies)

    const progress = async (): Promise<number[]> =>
        (
            await request(app)
                .get('/api/v1/student/courses/node/progress')
                .set('Cookie', studentCookies)
        ).body.completedLessonIds

    const addSection = async (courseId: number, title: string) =>
        (await admin('post', `/courses/${courseId}/sections`).send({ title }))
            .body.id as number

    const addLesson = async (
        sectionId: number,
        title: string,
        status = 'published',
    ) =>
        (
            await admin('post', `/course-sections/${sectionId}/lessons`).send({
                title,
                content: 'x',
                status,
            })
        ).body.id as number

    /** Published course "Node": sections "One" (lessons a, b) and "Two" (c). */
    const seed = async () => {
        const course = await admin('post', '/courses').send({
            title: 'Node',
            status: 'published',
        })
        const courseId = course.body.id as number
        const one = await addSection(courseId, 'One')
        const two = await addSection(courseId, 'Two')
        const a = await addLesson(one, 'a')
        const b = await addLesson(one, 'b')
        const c = await addLesson(two, 'c')
        return { courseId, one, two, a, b, c }
    }

    const outline = async (courseId: number) => {
        const { body } = await admin('get', `/courses/${courseId}`)
        return body.sections.map(
            (section: { title: string; lessons: { title: string }[] }) => [
                section.title,
                section.lessons.map((lesson) => lesson.title),
            ],
        )
    }

    const trash = async () => (await admin('get', '/trash')).body

    const restore = (type: string, id: number) =>
        admin('post', `/trash/${type}/${id}/restore`)

    const updatedAt = async () => {
        const options = { withDeleted: true, order: { id: 'ASC' } } as const
        const courses = await connection.getRepository(Course).find(options)
        const lessons = await connection.getRepository(Lesson).find(options)
        return [...courses, ...lessons].map((row) => row.updatedAt)
    }

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies
        studentCookies = (await createStudentSession(connection)).cookies
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('returns 401 for visitors and students', async () => {
        const responses = [
            await visitor('/admin/trash'),
            await request(app)
                .post('/api/v1/admin/trash/course/1/restore')
                .set('Cookie', studentCookies),
            await request(app).delete('/api/v1/admin/trash/course/1'),
        ]
        expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401])
    })

    describe('a trashed course', () => {
        it('is gone everywhere, and cannot be changed', async () => {
            const { courseId, one, a } = await seed()
            expect(
                (await admin('delete', `/courses/${courseId}`)).statusCode,
            ).toBe(204)

            expect((await visitor('/courses')).body.total).toBe(0)
            expect((await admin('get', '/courses')).body.total).toBe(0)
            const outlineBody = {
                sections: [{ id: one, lessonIds: [a] }],
            }
            const responses = [
                await visitor('/courses/node'),
                await visitor('/courses/node/lessons/a'),
                await admin('get', `/courses/${courseId}`),
                await admin('patch', `/courses/${courseId}`).send({
                    title: 'x',
                }),
                await admin('delete', `/courses/${courseId}`),
                await admin('put', `/courses/${courseId}/outline`).send(
                    outlineBody,
                ),
                await admin('post', `/courses/${courseId}/sections`).send({
                    title: 'x',
                }),
                await admin('patch', `/course-sections/${one}`).send({
                    title: 'x',
                }),
                await admin('delete', `/course-sections/${one}`),
                await admin('post', `/course-sections/${one}/lessons`).send({
                    title: 'x',
                    content: 'x',
                }),
                await admin('get', `/lessons/${a}`),
                await admin('patch', `/lessons/${a}`).send({ title: 'x' }),
                await admin('delete', `/lessons/${a}`),
                await complete(a),
            ]
            expect(responses.map((r) => r.statusCode)).toEqual(
                responses.map(() => 404),
            )

            await restore('course', courseId)
            expect(await outline(courseId)).toEqual([
                ['One', ['a', 'b']],
                ['Two', ['c']],
            ])
        })

        it('comes back with its lessons, progress and dates', async () => {
            const { courseId, a } = await seed()
            await complete(a)
            const before = await updatedAt()

            await admin('delete', `/courses/${courseId}`)
            expect(await updatedAt()).toEqual(before)
            expect((await restore('course', courseId)).statusCode).toBe(204)

            expect(await updatedAt()).toEqual(before)
            expect(await progress()).toEqual([a])
            expect((await visitor('/courses/node/lessons/a')).statusCode).toBe(
                200,
            )
            expect((await restore('course', courseId)).statusCode).toBe(404)
        })

        it('keeps its slug reserved until it is deleted forever', async () => {
            const { courseId } = await seed()
            const create = async () =>
                (await admin('post', '/courses').send({ title: 'Node' })).body
                    .slug
            await admin('delete', `/courses/${courseId}`)

            expect(await create()).toBe('node-2')
            await admin('delete', `/trash/course/${courseId}`)
            expect(await create()).toBe('node')
        })
    })

    describe('a trashed section or lesson', () => {
        it('is left out of outlines, counts, pages and progress', async () => {
            const { courseId, one, a, c } = await seed()
            await complete(a)
            await complete(c)
            await admin('delete', `/lessons/${c}`)
            await admin('delete', `/course-sections/${one}`)

            expect(await outline(courseId)).toEqual([['Two', []]])
            expect((await visitor('/courses/node')).body).toMatchObject({
                lessonCount: 0,
                totalMinutes: 0,
                sections: [],
            })
            const pages = [
                await visitor('/courses/node/lessons/a'),
                await visitor('/courses/node/lessons/c'),
                await complete(c),
            ]
            expect(pages.map((r) => r.statusCode)).toEqual([404, 404, 404])
            expect(await progress()).toEqual([])
        })

        it('goes to the end when restored', async () => {
            const { courseId, one, a } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/course-sections/${one}`)

            await restore('section', one)
            await restore('lesson', a)

            expect(await outline(courseId)).toEqual([
                ['Two', ['c']],
                ['One', ['b', 'a']],
            ])
        })

        it('stays in the trash when it was there before its parent', async () => {
            const { courseId, one, a } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/course-sections/${one}`)
            await admin('delete', `/courses/${courseId}`)

            await restore('course', courseId)
            expect(await outline(courseId)).toEqual([['Two', ['c']]])
            await restore('section', one)
            expect(await outline(courseId)).toEqual([
                ['Two', ['c']],
                ['One', ['b']],
            ])
            expect((await trash()).data).toMatchObject([
                { type: 'lesson', id: a },
            ])
        })

        it('is not restored before its parent', async () => {
            const { courseId, one, a } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/course-sections/${one}`)

            const lesson = await restore('lesson', a)
            expect(lesson.statusCode).toBe(409)
            expect(lesson.body.errors[0].msg).toBe('Restore the section first.')

            await admin('delete', `/courses/${courseId}`)
            for (const response of [
                await restore('lesson', a),
                await restore('section', one),
            ]) {
                expect(response.statusCode).toBe(409)
                expect(response.body.errors[0].msg).toBe(
                    'Restore the course first.',
                )
            }
        })

        it('keeps a lesson slug reserved', async () => {
            const { one, a } = await seed()
            await admin('delete', `/lessons/${a}`)
            const response = await admin(
                'post',
                `/course-sections/${one}/lessons`,
            ).send({ title: 'a', content: 'x' })
            expect(response.body.slug).toBe('a-2')
        })
    })

    describe('the list', () => {
        it('has one row per action, newest first', async () => {
            const { courseId, one, a, c } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/course-sections/${one}`)
            const course = { courseId, courseTitle: 'Node' }
            const deletedAt = expect.any(String)

            expect(await trash()).toEqual({
                total: 2,
                currentPage: 1,
                perPage: 10,
                data: [
                    {
                        ...course,
                        type: 'section',
                        id: one,
                        title: 'One',
                        willBePublic: true,
                        separateItems: 1,
                        deletedAt,
                    },
                    {
                        ...course,
                        type: 'lesson',
                        id: a,
                        title: 'a',
                        // Its section is in the trash too.
                        willBePublic: false,
                        separateItems: 0,
                        deletedAt,
                    },
                ],
            })

            await admin('delete', `/lessons/${c}`)
            await admin('delete', `/courses/${courseId}`)
            const { data, total } = await trash()
            expect(total).toBe(4)
            // Section "One" and lessons a and c went to the trash on their own.
            expect(data[0]).toMatchObject({ separateItems: 3 })
            expect(data.map((row: { type: string }) => row.type)).toEqual([
                'course',
                'lesson',
                'section',
                'lesson',
            ])
            const page = await admin('get', '/trash?perPage=1&currentPage=2')
            expect(page.body.data).toMatchObject([{ type: 'lesson', id: c }])
        })

        it('says what would become public again', async () => {
            const { courseId, one, a, b, c } = await seed()
            const rows = async () =>
                Object.fromEntries(
                    (await trash()).data.map(
                        (row: {
                            type: string
                            id: number
                            willBePublic: boolean
                        }) => [`${row.type}-${row.id}`, row.willBePublic],
                    ),
                )
            await admin('patch', `/lessons/${b}`).send({ status: 'draft' })
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/lessons/${c}`)
            await admin('delete', `/course-sections/${one}`)
            expect(await rows()).toEqual({
                [`lesson-${a}`]: false,
                [`lesson-${c}`]: true,
                // Only the draft lesson comes back with it.
                [`section-${one}`]: false,
            })

            await admin('patch', `/courses/${courseId}`).send({
                status: 'draft',
            })
            expect((await rows())[`lesson-${c}`]).toBe(false)
        })
    })

    describe('deleting forever', () => {
        it('works only from the trash and takes everything along', async () => {
            const { courseId, a } = await seed()
            await complete(a)
            const live = await admin('delete', `/trash/course/${courseId}`)
            expect(live.statusCode).toBe(404)

            await admin('delete', `/courses/${courseId}`)
            const gone = await admin('delete', `/trash/course/${courseId}`)
            expect(gone.statusCode).toBe(204)

            const all = { withDeleted: true }
            const counts = [
                await connection.getRepository(Course).count(all),
                await connection.getRepository(CourseSection).count(all),
                await connection.getRepository(Lesson).count(all),
                await connection.getRepository(LessonCompletion).count(),
            ]
            expect(counts).toEqual([0, 0, 0, 0])
        })

        it('takes along lessons that were trashed from it earlier', async () => {
            const { a, one, c } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/lessons/${c}`)
            await admin('delete', `/course-sections/${one}`)
            await admin('delete', `/trash/section/${one}`)
            expect((await trash()).data).toMatchObject([
                { type: 'lesson', id: c },
            ])
        })

        it('of a lesson leaves the others', async () => {
            const { courseId, a } = await seed()
            await admin('delete', `/lessons/${a}`)
            await admin('delete', `/trash/lesson/${a}`)
            expect(await outline(courseId)).toEqual([
                ['One', ['b']],
                ['Two', ['c']],
            ])
            expect((await trash()).total).toBe(0)
        })
    })

    it('rejects an unknown type or id', async () => {
        const responses = [
            await restore('blog', 1),
            await admin('delete', '/trash/course/x'),
            await restore('lesson', 999),
            await restore('section', 999),
            await admin('delete', '/trash/section/999'),
        ]
        expect(responses.map((r) => r.statusCode)).toEqual([
            400, 400, 404, 404, 404,
        ])
    })
})
