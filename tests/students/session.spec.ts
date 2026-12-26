import { createHash } from 'node:crypto'
import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { SessionService } from '../../src/modules/students/session.service'
import { StudentSession } from '../../src/modules/students/student-session.entity'
import { createStudentSession, getCookie, resetDatabase } from '../utils'

const DAY_MS = 24 * 60 * 60 * 1000

/** The raw token inside the cookies of `createStudentSession`. */
const tokenOf = (cookies: string[]) => cookies[0]!.split('=')[1]!

const sha256 = (value: string) =>
    createHash('sha256').update(value).digest('hex')

const setCookies = (response: request.Response) =>
    (response.headers['set-cookie'] as unknown as string[] | undefined) ?? []

describe('Student sessions', () => {
    let connection: DataSource

    const sessions = () => connection.getRepository(StudentSession)

    const self = (cookies: string[] = []) =>
        request(app).get('/api/v1/student/self').set('Cookie', cookies)

    /** Moves the expiry of every session to `days` from now. */
    const expireIn = (days: number) =>
        sessions()
            .createQueryBuilder()
            .update()
            .set({ expiresAt: new Date(Date.now() + days * DAY_MS) })
            .execute()

    /** Days until the only session expires. */
    const daysLeft = async () => {
        const [session] = await sessions().find()
        return (session!.expiresAt.getTime() - Date.now()) / DAY_MS
    }

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    afterAll(async () => {
        await connection.destroy()
    })

    describe('GET /student/self', () => {
        it('returns name, email and avatar of the signed in student', async () => {
            const { cookies } = await createStudentSession(connection, {
                name: 'Rahim',
                email: 'Rahim@Example.com',
                avatarUrl: 'https://example.com/a.png',
            })

            const response = await self(cookies)

            expect(response.statusCode).toBe(200)
            expect(response.body).toEqual({
                student: {
                    name: 'Rahim',
                    email: 'rahim@example.com',
                    avatarUrl: 'https://example.com/a.png',
                },
            })
        })

        it.each([
            ['no cookie', []],
            ['an unknown token', ['studentSession=unknown']],
            ['an empty cookie', ['studentSession=']],
            ['a JSON cookie', ['studentSession=j%3A%7B%22a%22%3A1%7D']],
        ])('returns no student for %s', async (_name, cookies) => {
            await createStudentSession(connection)

            const response = await self(cookies)

            expect(response.statusCode).toBe(200)
            expect(response.body).toEqual({ student: null })
        })

        it('returns no student for an expired session', async () => {
            const { cookies } = await createStudentSession(connection)
            await expireIn(-1)

            const response = await self(cookies)

            expect(response.statusCode).toBe(200)
            expect(response.body).toEqual({ student: null })
            expect(setCookies(response)).toEqual([])
        })

        it('is a 500, not signed out, when the lookup fails', async () => {
            const { cookies } = await createStudentSession(connection)
            jest.spyOn(sessions(), 'findOne').mockRejectedValue(
                new Error('database is down'),
            )

            const response = await self(cookies)

            expect(response.statusCode).toBe(500)
        })
    })

    it('stores a SHA-256 hash, not the token', async () => {
        const { cookies } = await createStudentSession(connection)
        const token = tokenOf(cookies)

        const [session] = await sessions().find()

        expect(Buffer.from(token, 'base64url')).toHaveLength(32)
        expect(session!.tokenHash).toBe(sha256(token))
    })

    it('extends a session used after half its life', async () => {
        const { cookies } = await createStudentSession(connection)
        await expireIn(14)

        const response = await self(cookies)

        expect(await daysLeft()).toBeCloseTo(30, 2)
        expect(getCookie(response, 'studentSession')).toBe(tokenOf(cookies))
        const [cookie] = setCookies(response)
        expect(cookie).toContain('Max-Age=2592000')
        expect(cookie).toContain('HttpOnly')
        expect(cookie).toContain('SameSite=Lax')
    })

    it('leaves a session in the first half of its life alone', async () => {
        const { cookies } = await createStudentSession(connection)
        await expireIn(20)

        const response = await self(cookies)

        expect(response.body.student).not.toBeNull()
        expect(await daysLeft()).toBeCloseTo(20, 2)
        expect(setCookies(response)).toEqual([])
    })

    it('removes only the expired sessions of the student on sign in', async () => {
        const service = new SessionService(connection)
        const { student } = await createStudentSession(connection)
        await createStudentSession(connection)
        await expireIn(-1)

        await service.create(student.id)

        const left = await sessions().find()
        expect(left).toHaveLength(2)
        expect(left.filter((s) => s.studentId === student.id)).toHaveLength(1)
    })

    describe('POST /student/logout', () => {
        const logout = (cookies: string[] = []) =>
            request(app).post('/api/v1/student/logout').set('Cookie', cookies)

        it('deletes the session and clears the cookie', async () => {
            const { cookies } = await createStudentSession(connection)
            await expireIn(14)

            const response = await logout(cookies)

            expect(response.statusCode).toBe(204)
            expect(setCookies(response)).toHaveLength(1)
            expect(getCookie(response, 'studentSession')).toBe('')
            expect(await sessions().count()).toBe(0)
            expect((await self(cookies)).body).toEqual({ student: null })
        })

        it('succeeds without a session and keeps other sessions', async () => {
            await createStudentSession(connection)

            const response = await logout()

            expect(response.statusCode).toBe(204)
            expect(await sessions().count()).toBe(1)
        })
    })

    it('never opens an admin route', async () => {
        const { cookies } = await createStudentSession(connection)
        const token = tokenOf(cookies)
        const blogs = () => request(app).get('/api/v1/admin/blogs')

        // The token is really valid, so a 401 below is not a broken token.
        expect((await self(cookies)).body.student).not.toBeNull()

        const responses = [
            await blogs().set('Cookie', cookies),
            await blogs().set('Cookie', [`accessToken=${token}`]),
            await blogs().set('Authorization', `Bearer ${token}`),
        ]

        expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401])
    })
})
