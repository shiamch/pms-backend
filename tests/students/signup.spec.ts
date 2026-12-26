import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { Mail, mailer } from '../../src/common/mail/mailer'
import { AppDataSource } from '../../src/config/data-source'
import logger from '../../src/config/logger'
import { StudentEmailCode } from '../../src/modules/students/password/student-email-code.entity'
import { StudentSession } from '../../src/modules/students/student-session.entity'
import { Student } from '../../src/modules/students/student.entity'
import { getCookie, resetDatabase } from '../utils'
import {
    codeIn,
    fakeMailer,
    postAuth,
    RAHIM,
    selfOf,
    ticketOf,
    wrongCode,
} from '../utils/student-auth'

const MINUTE = 60 * 1000

describe('Student signup', () => {
    let connection: DataSource
    let mails: Mail[]
    let send: jest.SpyInstance

    const students = () => connection.getRepository(Student)
    const codes = () => connection.getRepository(StudentEmailCode)

    const from = (ip: string) => ({ 'X-Forwarded-For': ip })

    const ask = (input: object = {}) =>
        postAuth('/signup', { ...RAHIM, ...input })

    /** Asks for a signup and returns the ticket cookie and the code. */
    const signUp = async (input: object = {}) => {
        const response = await ask(input)
        expect(response.statusCode).toBe(202)
        return {
            response,
            cookie: ticketOf(response),
            code: codeIn(mails.at(-1)),
        }
    }

    const verify = (code: string | null, cookie?: string) =>
        postAuth('/signup/verify', { code }, cookie)

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        ;({ mails, send } = fakeMailer())
    })

    afterEach(() => jest.restoreAllMocks())

    afterAll(async () => {
        await connection.destroy()
    })

    it('creates no account before the code is entered', async () => {
        const { response } = await signUp()

        expect(response.body).toEqual({})
        expect(getCookie(response, 'studentSession')).toBeNull()
        expect(await students().count()).toBe(0)
        expect(mails.map(({ to }) => to)).toEqual(['rahim@example.com'])
        const ticket = (
            response.headers['set-cookie'] as unknown as string[]
        ).find((cookie) => cookie.startsWith('studentEmailCode='))
        expect(ticket).toContain('Max-Age=900;')
        expect(ticket).toContain('HttpOnly')
        expect(ticket).toContain('SameSite=Lax')
    })

    it('creates the account and signs in with the code', async () => {
        const { cookie, code } = await signUp()

        const response = await verify(code, cookie)

        expect(response.statusCode).toBe(200)
        const student = {
            name: 'আব্দুর রহিম',
            email: 'rahim@example.com',
            avatarUrl: null,
        }
        expect(response.body).toEqual({ student })
        expect(await selfOf(response)).toEqual(student)
        expect(getCookie(response, 'studentEmailCode')).toBe('')
        expect(await codes().count()).toBe(0)
    })

    it('stores only hashes', async () => {
        const { cookie, code } = await signUp()
        const [row] = await codes().find()

        const stored = JSON.stringify(row)
        expect(stored).not.toContain(RAHIM.password)
        expect(stored).not.toContain(code)
        expect(stored).not.toContain(cookie.split('=')[1])

        await verify(code, cookie)
        const student = await students()
            .createQueryBuilder('s')
            .addSelect('s.passwordHash')
            .getOneOrFail()
        expect(student.passwordHash).toMatch(/^\$2b\$/)
    })

    describe('code', () => {
        it('works once', async () => {
            const { cookie, code } = await signUp()
            await verify(code, cookie)

            expect((await verify(code, cookie)).statusCode).toBe(410)
        })

        it('works only in the browser that asked', async () => {
            const { code } = await signUp()
            const other = await signUp({ email: 'other@example.com' })

            expect((await verify(code)).statusCode).toBe(410)
            const response = await verify(code, other.cookie)
            expect(response.statusCode).toBe(code === other.code ? 200 : 400)
        })

        it('says which field is wrong', async () => {
            const { cookie, code } = await signUp()

            const response = await verify(wrongCode(code!), cookie)

            expect(response.statusCode).toBe(400)
            expect(response.body.errors[0].path).toBe('code')
        })

        it('is refused after 5 wrong tries', async () => {
            const { cookie, code } = await signUp()
            for (let i = 0; i < 5; i++) await verify(wrongCode(code!), cookie)

            expect((await verify(code, cookie)).statusCode).toBe(410)
            expect(await students().count()).toBe(0)
        })

        it('works at the fifth try', async () => {
            const { cookie, code } = await signUp()
            for (let i = 0; i < 4; i++) await verify(wrongCode(code!), cookie)

            expect((await verify(code, cookie)).statusCode).toBe(200)
        })

        it('counts tries that are sent at the same moment', async () => {
            const { cookie, code } = await signUp()

            const tries = await Promise.all(
                Array.from({ length: 8 }, () =>
                    verify(wrongCode(code!), cookie),
                ),
            )

            const statuses = tries.map(({ statusCode }) => statusCode)
            expect(statuses.filter((status) => status === 400)).toHaveLength(5)
            expect((await verify(code, cookie)).statusCode).toBe(410)
        })

        it('opens one session when sent twice at once', async () => {
            const { cookie, code } = await signUp()

            const both = await Promise.all([
                verify(code, cookie),
                verify(code, cookie),
            ])

            const statuses = both.map(({ statusCode }) => statusCode).sort()
            expect(statuses[0]).toBe(200)
            expect([409, 410]).toContain(statuses[1])
            expect(await students().count()).toBe(1)
            expect(await connection.getRepository(StudentSession).count()).toBe(
                1,
            )
        })

        it('expires after 15 minutes', async () => {
            const { cookie, code } = await signUp()
            const [row] = await codes().find()
            const left = row!.expiresAt.getTime() - Date.now()
            expect(left).toBeGreaterThan(14 * MINUTE)
            expect(left).toBeLessThanOrEqual(15 * MINUTE)
            await codes().update(row!.id, { expiresAt: new Date() })

            expect((await verify(code, cookie)).statusCode).toBe(410)
        })

        it.each([undefined, 123456, '12345', '1234567', 'abcdef', ['123456']])(
            'must be 6 digits, not %p',
            async (code) => {
                const { cookie } = await signUp()

                const response = await postAuth(
                    '/signup/verify',
                    { code },
                    cookie,
                )
                expect(response.statusCode).toBe(400)
            },
        )
    })

    describe('an email that has an account', () => {
        const GOOGLE_STUDENT = {
            email: 'rahim@example.com',
            name: 'Rahim',
            avatarUrl: null,
        }

        it('gets the same answer, and a mail without a code', async () => {
            const fresh = await signUp({ email: 'new@example.com' })
            await students().save(GOOGLE_STUDENT)

            const known = await signUp()

            expect(known.response.body).toEqual(fresh.response.body)
            expect(ticketOf(known.response)).toHaveLength(fresh.cookie.length)
            expect(known.code).toBeNull()
            expect(mails.at(-1)!.text).toContain('/forgot-password')
            const wrong = await verify('123456', known.cookie)
            expect(wrong.statusCode).toBe(400)
        })

        it('is told so when the account was made meanwhile', async () => {
            const first = await signUp()
            const second = await signUp({ password: 'other-password' })
            await verify(first.code, first.cookie)

            const response = await verify(second.code, second.cookie)

            expect(response.statusCode).toBe(409)
            expect(getCookie(response, 'studentSession')).toBeNull()
            expect(await students().count()).toBe(1)
            const signIn = (password: string) =>
                postAuth('/signin', { email: RAHIM.email, password })
            expect((await signIn(RAHIM.password)).statusCode).toBe(200)
            expect((await signIn('other-password')).statusCode).toBe(400)
        })
    })

    it('leaves the email free when someone else asked for it', async () => {
        await signUp({ password: 'a-strangers-one' })
        const owner = await signUp()

        await verify(owner.code, owner.cookie)

        const response = await postAuth('/signin', {
            email: RAHIM.email,
            password: 'a-strangers-one',
        })
        expect(response.statusCode).toBe(400)
    })

    describe('resend', () => {
        const resend = (cookie?: string) => postAuth('/code/resend', {}, cookie)

        it('replaces the code and keeps the tries', async () => {
            const { cookie, code } = await signUp()
            for (let i = 0; i < 4; i++) await verify(wrongCode(code!), cookie)

            const response = await resend(cookie)

            expect(response.statusCode).toBe(202)
            expect(ticketOf(response)).toBe(cookie)
            const [row] = await codes().find()
            expect(row).toMatchObject({ sends: 2, attempts: 4 })
            const next = codeIn(mails.at(-1))
            expect((await verify(next, cookie)).statusCode).toBe(200)
        })

        it('stops after 3 mails', async () => {
            const { cookie } = await signUp()

            expect((await resend(cookie)).statusCode).toBe(202)
            expect((await resend(cookie)).statusCode).toBe(202)
            expect((await resend(cookie)).statusCode).toBe(429)
            expect(mails).toHaveLength(3)
        })

        it('needs a live request', async () => {
            expect((await resend()).statusCode).toBe(410)
            const { cookie } = await signUp()
            await codes().updateAll({ expiresAt: new Date() })
            expect((await resend(cookie)).statusCode).toBe(410)
        })
    })

    describe('mails per email a day', () => {
        it('stops one visitor at the fourth request', async () => {
            const ask = () => postAuth('/signup', RAHIM).set(from('10.9.0.1'))
            for (let i = 0; i < 3; i++) {
                expect((await ask()).statusCode).toBe(202)
            }

            expect((await ask()).statusCode).toBe(429)
            const forgot = await postAuth('/password/forgot', {
                email: RAHIM.email.toUpperCase(),
            }).set(from('10.9.0.1'))
            expect(forgot.statusCode).toBe(429)
            await signUp()
        })

        it('stops the eleventh of all visitors, resends included', async () => {
            const { cookie } = await signUp()
            await postAuth('/code/resend', {}, cookie)
            for (let i = 0; i < 8; i++) await signUp()

            expect((await ask()).statusCode).toBe(429)
            const resend = await postAuth('/code/resend', {}, cookie)
            expect(resend.statusCode).toBe(429)
            expect(mails).toHaveLength(10)
            await signUp({ email: 'other@example.com' })
        })

        it('counts requests that come at the same moment', async () => {
            const all = await Promise.all(
                Array.from({ length: 13 }, () => ask()),
            )

            const accepted = all.filter(({ statusCode }) => statusCode === 202)
            expect(accepted).toHaveLength(10)
        })

        it('forgets them after a day', async () => {
            for (let i = 0; i < 10; i++) await signUp()
            const before = new Date(Date.now() - 24 * 60 * MINUTE - 1000)
            await codes().updateAll({ createdAt: before, expiresAt: before })

            await signUp()

            expect(await codes().count()).toBe(1)
        })
    })

    describe('fields', () => {
        it.each([
            ['firstName', ' '],
            ['firstName', undefined],
            ['lastName', 'x'.repeat(101)],
            ['lastName', 'a\u0000b'],
            ['email', 'not-an-email'],
            ['email', ['a@example.com']],
            ['password', '1234567'],
            ['password', 'x'.repeat(73)],
            ['password', 'ক'.repeat(25)],
            ['password', { length: 9 }],
        ])('refuses the %s %p', async (field, value) => {
            const response = await postAuth('/signup', {
                ...RAHIM,
                [field]: value,
            })

            expect(response.statusCode).toBe(400)
            expect(response.body.errors[0].path).toBe(field)
            expect(mails).toEqual([])
        })

        it.each(['ক'.repeat(24), 'x'.repeat(72), '😀'.repeat(8)])(
            'accepts the password %s',
            async (password) => {
                await signUp({ password })
            },
        )

        it('accepts the longest names', async () => {
            const { cookie, code } = await signUp({
                firstName: 'ক'.repeat(100),
                lastName: 'খ'.repeat(100),
            })

            expect((await verify(code, cookie)).statusCode).toBe(200)
        })

        it('refuses a body that is not JSON', async () => {
            const response = await request(app)
                .post('/api/v1/student-auth/signup')
                .type('text/plain')
                .send(JSON.stringify(RAHIM))
            expect(response.statusCode).toBe(400)
        })
    })

    describe('mail', () => {
        it('is not accepted without a mail service', async () => {
            jest.spyOn(mailer, 'isConfigured').mockReturnValue(false)

            const response = await postAuth('/signup', RAHIM)

            expect(response.statusCode).toBe(503)
            expect(getCookie(response, 'studentEmailCode')).toBeNull()
            expect(await codes().count()).toBe(0)
        })

        it('does not count when it could not be sent', async () => {
            send.mockRejectedValue(new Error('Mail was not sent: ETIMEDOUT'))

            const response = await postAuth('/signup', RAHIM)

            expect(response.statusCode).toBe(503)
            expect(await codes().count()).toBe(0)
        })

        it('has no text that the sender typed', async () => {
            await signUp({ firstName: 'visit-evil.example' })

            expect(JSON.stringify(mails)).not.toContain('evil')
        })
    })

    it('keeps secrets out of answers and logs', async () => {
        const logs = (['info', 'warn', 'error'] as const).map((level) =>
            jest.spyOn(logger, level),
        )
        const { cookie, code } = await signUp()
        const answers = [
            await postAuth('/signup', { ...RAHIM, lastName: '' }),
            await postAuth('/signup', { ...RAHIM, password: 'short-1' }),
            await verify(wrongCode(code!), cookie),
            await verify(code, cookie),
            await verify(code, cookie),
            await postAuth('/signin', { ...RAHIM, password: 'wrong-one' }),
        ]
        send.mockRejectedValue(new Error('Mail was not sent: EENVELOPE'))
        answers.push(await postAuth('/signup', RAHIM))

        const calls = logs.flatMap((log) => log.mock.calls)
        expect(calls.length).toBeGreaterThan(0)
        const logged = JSON.stringify(calls).toLowerCase()
        const answered = JSON.stringify(
            answers.map(({ body }) => body as object),
        )
        const secrets = [
            RAHIM.password,
            'short-1',
            'wrong-one',
            code!,
            cookie.split('=')[1]!,
            '$2b$',
        ]
        expect(secrets.filter((s) => answered.includes(s))).toEqual([])
        expect(
            [...secrets, 'rahim@'].filter((s) =>
                logged.includes(s.toLowerCase()),
            ),
        ).toEqual([])
    })
})
