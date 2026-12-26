import bcrypt from 'bcrypt'
import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { Mail, mailer } from '../../src/common/mail/mailer'
import { AppDataSource } from '../../src/config/data-source'
import { PasswordService } from '../../src/modules/students/password/password.service'
import { StudentSession } from '../../src/modules/students/student-session.entity'
import { Student } from '../../src/modules/students/student.entity'
import { StudentService } from '../../src/modules/students/student.service'
import { createStudentSession, getCookie, resetDatabase } from '../utils'
import {
    codeIn,
    fakeMailer,
    postAuth,
    RAHIM,
    selfOf,
    ticketOf,
    wrongCode,
} from '../utils/student-auth'

const EMAIL = 'rahim@example.com'
const NEW_PASSWORD = 'a-new-password'

describe('Student password', () => {
    let connection: DataSource
    let mails: Mail[]
    let send: jest.SpyInstance

    const students = () => connection.getRepository(Student)
    const sessions = () => connection.getRepository(StudentSession)

    const createStudent = async (overrides: Partial<Student> = {}) =>
        students().save({
            email: EMAIL,
            name: 'আব্দুর রহিম',
            firstName: 'আব্দুর',
            lastName: 'রহিম',
            avatarUrl: null,
            passwordHash: await new PasswordService().hash(RAHIM.password),
            ...overrides,
        })

    const signIn = (password: string, email = RAHIM.email) =>
        postAuth('/signin', { email, password })

    const forgot = async (email = RAHIM.email) => {
        const response = await postAuth('/password/forgot', { email })
        expect(response.statusCode).toBe(202)
        await new Promise((resolve) => setTimeout(resolve, 50))
        return {
            response,
            cookie: ticketOf(response),
            code: codeIn(mails.at(-1)),
        }
    }

    const reset = (
        code: string | null,
        cookie?: string,
        password = NEW_PASSWORD,
    ) => postAuth('/password/reset', { code, password }, cookie)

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

    describe('sign-in', () => {
        it('opens a session, whatever the letters of the email', async () => {
            await createStudent()

            const response = await signIn(RAHIM.password, ' RAHIM@example.com ')

            expect(response.statusCode).toBe(200)
            const student = {
                name: 'আব্দুর রহিম',
                email: EMAIL,
                avatarUrl: null,
            }
            expect(response.body).toEqual({ student })
            expect(await selfOf(response)).toEqual(student)
        })

        it('answers every failure alike', async () => {
            await createStudent()
            await createStudent({
                email: 'google@example.com',
                passwordHash: null,
            })

            const failures = [
                await signIn('wrong-password'),
                await signIn('wrong-password', 'nobody@example.com'),
                await signIn('wrong-password', 'google@example.com'),
            ]

            const [first, ...others] = failures.map(({ statusCode, body }) => ({
                statusCode,
                msg: body.errors[0].msg as string,
                keys: Object.keys(body.errors[0] as object),
            }))
            expect(first!.statusCode).toBe(400)
            expect(others).toEqual([first, first])
            expect(await sessions().count()).toBe(0)
        })

        it('never matches without a hash', async () => {
            const service = new PasswordService()
            expect(await service.matches('x', null)).toBe(false)
            expect(await service.matches('x', undefined)).toBe(false)
        })

        it('stops after 10 failures for one email', async () => {
            await createStudent({ email: 'limited@example.com' })
            await createStudent({ email: 'free@example.com' })
            const attempt = (password: string) =>
                signIn(password, 'Limited@example.com')
            expect((await attempt(RAHIM.password)).statusCode).toBe(200)
            for (let i = 0; i < 10; i++) {
                expect((await attempt('wrong-password')).statusCode).toBe(400)
            }

            expect((await attempt(RAHIM.password)).statusCode).toBe(429)
            const other = await signIn(RAHIM.password, 'free@example.com')
            expect(other.statusCode).toBe(200)
        })

        it('does not open an admin route', async () => {
            await createStudent()
            const response = await signIn(RAHIM.password)

            const admin = await request(app)
                .get('/api/v1/admin/courses')
                .set('Cookie', [
                    `studentSession=${getCookie(response, 'studentSession')}`,
                    `accessToken=${getCookie(response, 'studentSession')}`,
                ])

            expect(admin.statusCode).toBe(401)
        })
    })

    describe('forgotten', () => {
        it('replaces the password and ends the other sessions', async () => {
            const { id } = await createStudent()
            const old = await signIn(RAHIM.password)
            const bystander = await createStudentSession(connection)
            const { cookie, code } = await forgot()

            const response = await reset(code, cookie)

            expect(response.statusCode).toBe(200)
            expect(getCookie(response, 'studentEmailCode')).toBe('')
            expect(await selfOf(old)).toBeNull()
            expect(await selfOf(response)).toMatchObject({ email: EMAIL })
            expect(await sessions().countBy({ studentId: id })).toBe(1)
            expect(
                await sessions().countBy({ studentId: bystander.student.id }),
            ).toBe(1)
            expect((await signIn(RAHIM.password)).statusCode).toBe(400)
            expect((await signIn(NEW_PASSWORD)).statusCode).toBe(200)
        })

        it('uses a code once', async () => {
            await createStudent()
            const { cookie, code } = await forgot()
            await reset(code, cookie)

            const again = await reset(code, cookie, 'yet-another-one')

            expect(again.statusCode).toBe(410)
            expect((await signIn(NEW_PASSWORD)).statusCode).toBe(200)
        })

        it('ends a sign-in that overlaps with the reset', async () => {
            const { id } = await createStudent()
            const { cookie, code } = await forgot()
            // Holds the sign-in after its password was found right.
            let compared = () => {}
            let goOn = () => {}
            const isCompared = new Promise<void>((resolve) => {
                compared = resolve
            })
            const mayGoOn = new Promise<void>((resolve) => (goOn = resolve))
            const { compare } = bcrypt
            jest.spyOn(bcrypt, 'compare').mockImplementationOnce((async (
                password: string,
                hash: string,
            ) => {
                const isSame = await compare(password, hash)
                compared()
                await mayGoOn
                return isSame
            }) as never)
            const late = signIn(RAHIM.password).then((response) => response)
            await isCompared
            expect((await reset(code, cookie)).statusCode).toBe(200)
            goOn()

            expect((await late).statusCode).toBe(400)
            expect(await sessions().countBy({ studentId: id })).toBe(1)
        })

        it('ends every other code of the student', async () => {
            await createStudent()
            const other = await forgot()
            const { cookie, code } = await forgot()
            await reset(code, cookie)

            const response = await reset(other.code, other.cookie, 'intruder-1')

            expect(response.statusCode).toBe(410)
            expect((await signIn(NEW_PASSWORD)).statusCode).toBe(200)
        })

        it('changes nothing with a wrong code', async () => {
            await createStudent()
            const old = await signIn(RAHIM.password)
            const { cookie, code } = await forgot()

            const response = await reset(wrongCode(code!), cookie)

            expect(response.statusCode).toBe(400)
            expect(response.body.errors[0].path).toBe('code')
            expect(await selfOf(old)).not.toBeNull()
            expect((await signIn(RAHIM.password)).statusCode).toBe(200)
        })

        it('keeps codes for signup and for a password apart', async () => {
            const signUp = await postAuth('/signup', RAHIM)
            const signUpCode = codeIn(mails.at(-1))
            await createStudent()
            const { cookie, code } = await forgot()

            const crossed = await reset(signUpCode, ticketOf(signUp))
            expect(crossed.statusCode).toBe(410)
            const other = await postAuth('/signup/verify', { code }, cookie)
            expect(other.statusCode).toBe(410)
        })

        it('answers alike for an email without an account', async () => {
            await createStudent()
            const known = await forgot()
            mails.length = 0

            const unknown = await forgot('nobody@example.com')

            expect(unknown.response.body).toEqual(known.response.body)
            expect(unknown.cookie).toHaveLength(known.cookie.length)
            expect(mails).toEqual([])
            const resend = await postAuth('/code/resend', {}, unknown.cookie)
            expect(resend.statusCode).toBe(202)
            expect(mails).toEqual([])
            const guess = await reset('123456', unknown.cookie)
            expect(guess.statusCode).toBe(400)
        })

        it('sends the code again', async () => {
            await createStudent()
            const { cookie } = await forgot()

            await postAuth('/code/resend', {}, cookie)
            await new Promise((resolve) => setTimeout(resolve, 50))

            expect(mails).toHaveLength(2)
            const response = await reset(codeIn(mails.at(-1)), cookie)
            expect(response.statusCode).toBe(200)
        })

        it('does not say that a mail failed', async () => {
            await createStudent()
            send.mockRejectedValue(new Error('Mail was not sent: ETIMEDOUT'))

            await forgot()
        })

        it('answers before the mail is sent', async () => {
            await createStudent()
            let finish = () => {}
            send.mockReturnValue(
                new Promise<void>((resolve) => (finish = resolve)),
            )

            const response = await postAuth('/password/forgot', {
                email: EMAIL,
            })

            expect(response.statusCode).toBe(202)
            finish()
        })

        it('needs a mail service', async () => {
            jest.spyOn(mailer, 'isConfigured').mockReturnValue(false)

            const response = await postAuth('/password/forgot', {
                email: EMAIL,
            })

            expect(response.statusCode).toBe(503)
        })

        it('checks the new password', async () => {
            await createStudent()
            const { cookie, code } = await forgot()

            const short = await reset(code, cookie, 'short')

            expect(short.statusCode).toBe(400)
            expect(short.body.errors[0].path).toBe('password')
            expect((await reset(code, cookie)).statusCode).toBe(200)
        })
    })

    describe('with Google', () => {
        const signInWithGoogle = () =>
            new StudentService(connection).signIn('google', {
                providerUserId: 'google-1',
                email: RAHIM.email,
                emailVerified: true,
                name: 'Rahim G',
                avatarUrl: 'https://lh3.googleusercontent.com/a',
            })

        it('lets a Google student set a first password', async () => {
            const { id } = await signInWithGoogle()
            const { cookie, code } = await forgot()

            await reset(code, cookie)

            expect((await signIn(NEW_PASSWORD)).statusCode).toBe(200)
            expect((await signInWithGoogle()).id).toBe(id)
            expect((await signIn(NEW_PASSWORD)).statusCode).toBe(200)
            expect(await students().count()).toBe(1)
        })

        it('opens the account of a password student', async () => {
            const { id } = await createStudent()

            const student = await signInWithGoogle()

            expect(student).toMatchObject({
                id,
                name: 'আব্দুর রহিম',
                avatarUrl: 'https://lh3.googleusercontent.com/a',
            })
            expect((await signIn(RAHIM.password)).statusCode).toBe(200)
        })
    })
})
