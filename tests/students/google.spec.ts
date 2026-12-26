import { createHash } from 'node:crypto'
import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { Config } from '../../src/config'
import { AppDataSource } from '../../src/config/data-source'
import logger from '../../src/config/logger'
import { OAuthProfile } from '../../src/modules/students/oauth/oauth-provider'
import { StudentIdentity } from '../../src/modules/students/student-identity.entity'
import { StudentSession } from '../../src/modules/students/student-session.entity'
import { Student } from '../../src/modules/students/student.entity'
import { StudentService } from '../../src/modules/students/student.service'
import { getCookie, resetDatabase } from '../utils'

const START = '/api/v1/student-auth/google'
const CALLBACK = `${START}/callback`
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const PROFILE_URL = 'https://openidconnect.googleapis.com/v1/userinfo'
const SITE = 'https://site.test'
const LESSON = '/courses/%E0%A6%86%E0%A6%AE%E0%A6%BE%E0%A6%B0/lesson-1?a=1&b=2'

const GOOGLE_USER = {
    sub: 'google-1',
    email: 'Rahim@Example.com',
    email_verified: true,
    name: 'Rahim',
    picture: 'https://lh3.googleusercontent.com/a',
}

const PROFILE: OAuthProfile = {
    providerUserId: 'google-1',
    email: 'Rahim@Example.com',
    emailVerified: true,
    name: 'Rahim',
    avatarUrl: 'https://lh3.googleusercontent.com/a',
}

const setCookies = (response: request.Response) =>
    (response.headers['set-cookie'] as unknown as string[] | undefined) ?? []

const cookieLine = (response: request.Response, name: string) =>
    setCookies(response).find((cookie) => cookie.startsWith(`${name}=`))

describe('Google sign-in', () => {
    const originalConfig = { ...Config }
    let connection: DataSource
    let unexpectedUrls: string[]
    let fetchMock: jest.SpyInstance

    const students = () => connection.getRepository(Student)
    const identities = () => connection.getRepository(StudentIdentity)
    const sessions = () => connection.getRepository(StudentSession)

    /** Fakes Google. Any other URL is recorded and fails the test. */
    const fakeGoogle = ({
        user = GOOGLE_USER as unknown,
        token = () => Response.json({ access_token: 'secret-access-token' }),
        profile = () => Response.json(user),
    }: {
        user?: unknown
        token?: () => Response
        profile?: () => Response
    } = {}) => {
        fetchMock.mockImplementation((input: string | URL | Request) => {
            const url = input instanceof Request ? input.url : String(input)
            if (url === TOKEN_URL) return Promise.resolve().then(token)
            if (url === PROFILE_URL) return Promise.resolve().then(profile)
            unexpectedUrls.push(url)
            return Promise.reject(new Error('Unexpected request'))
        })
    }

    const start = (returnTo?: string) =>
        request(app)
            .get(START)
            .query(returnTo === undefined ? {} : { returnTo })

    /** Starts a sign-in and returns what the browser and Google now hold. */
    const begin = async (returnTo?: string) => {
        const response = await start(returnTo)
        const url = new URL(response.headers.location!)
        return {
            url,
            state: url.searchParams.get('state')!,
            cookie: cookieLine(response, 'studentOAuth')!.split(';')[0]!,
        }
    }

    const callback = (query: Record<string, string>, cookie?: string) =>
        request(app)
            .get(CALLBACK)
            .query(query)
            .set('Cookie', cookie ? [cookie] : [])

    /** The whole flow, as a browser would do it. */
    const signIn = async (returnTo?: string) => {
        const { state, cookie } = await begin(returnTo)
        return callback({ state, code: 'secret-code' }, cookie)
    }

    const expectRefused = async (
        response: request.Response,
        returnTo = LESSON,
    ) => {
        expect(response.statusCode).toBe(302)
        const url = new URL(response.headers.location!)
        expect(url.origin + url.pathname).toBe(`${SITE}/login`)
        expect(Object.fromEntries(url.searchParams)).toEqual({
            error: 'google',
            returnTo,
        })
        expect(getCookie(response, 'studentSession')).toBeNull()
        expect(getCookie(response, 'studentOAuth')).toBe('')
        expect(await sessions().count()).toBe(0)
    }

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        Object.assign(Config, {
            GOOGLE_CLIENT_ID: 'client-id',
            GOOGLE_CLIENT_SECRET: 'client-secret',
            GOOGLE_REDIRECT_URI: `http://localhost:5600${CALLBACK}`,
            FRONTEND_URL: SITE,
        })
        unexpectedUrls = []
        fetchMock = jest.spyOn(globalThis, 'fetch')
        fakeGoogle()
    })

    afterEach(() => {
        jest.restoreAllMocks()
        Object.assign(Config, originalConfig)
        expect(unexpectedUrls).toEqual([])
    })

    afterAll(async () => {
        await connection.destroy()
    })

    describe('start', () => {
        it('redirects to Google with state and a PKCE challenge', async () => {
            const { url, state } = await begin(LESSON)

            expect(url.origin + url.pathname).toBe(
                'https://accounts.google.com/o/oauth2/v2/auth',
            )
            expect(Object.fromEntries(url.searchParams)).toEqual({
                client_id: 'client-id',
                redirect_uri: `http://localhost:5600${CALLBACK}`,
                response_type: 'code',
                scope: 'openid email profile',
                state: expect.stringMatching(/^[\w-]{43}$/),
                code_challenge: expect.stringMatching(/^[\w-]{43}$/),
                code_challenge_method: 'S256',
            })
            expect((await begin(LESSON)).state).not.toBe(state)
        })

        it('keeps the state in an httpOnly cookie for 10 minutes', async () => {
            const response = await start(LESSON)

            expect(response.statusCode).toBe(302)
            const cookie = cookieLine(response, 'studentOAuth')
            expect(cookie).toContain('Max-Age=600;')
            expect(cookie).toContain('HttpOnly')
            expect(cookie).toContain('SameSite=Lax')
        })

        it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const)(
            'goes to the login page without %s',
            async (name) => {
                Config[name] = ''

                const response = await start(LESSON)

                expect(response.statusCode).toBe(302)
                expect(response.headers.location).toBe(
                    `${SITE}/login?${new URLSearchParams({
                        error: 'unavailable',
                        returnTo: LESSON,
                    }).toString()}`,
                )
                expect(setCookies(response)).toEqual([])
            },
        )

        it('replaces an unsafe returnTo', async () => {
            Config.GOOGLE_CLIENT_ID = ''

            const response = await start('//evil.com')

            expect(response.headers.location).toBe(
                `${SITE}/login?error=unavailable&returnTo=%2Fcourses`,
            )
        })
    })

    describe('callback', () => {
        it('creates a student and signs them in', async () => {
            const response = await signIn(LESSON)

            expect(response.statusCode).toBe(302)
            expect(response.headers.location).toBe(SITE + LESSON)
            expect(getCookie(response, 'studentOAuth')).toBe('')
            expect(cookieLine(response, 'studentSession')).toContain(
                'Max-Age=2592000;',
            )
            const [student, ...others] = await students().find()
            expect(others).toEqual([])
            expect(student).toMatchObject({
                email: 'rahim@example.com',
                name: 'Rahim',
                avatarUrl: GOOGLE_USER.picture,
            })
            expect(await identities().find()).toEqual([
                {
                    id: expect.any(Number),
                    studentId: student!.id,
                    provider: 'google',
                    providerUserId: 'google-1',
                },
            ])
            const self = await request(app)
                .get('/api/v1/student/self')
                .set('Cookie', [
                    `studentSession=${getCookie(response, 'studentSession')}`,
                ])
            expect(self.body.student.email).toBe('rahim@example.com')
        })

        it('sends Google the code with the verifier of the challenge', async () => {
            const { url, state, cookie } = await begin()

            await callback({ state, code: 'secret-code' }, cookie)

            const [tokenCall, profileCall] = fetchMock.mock.calls
            const { code_verifier: verifier, ...body } = Object.fromEntries(
                new URLSearchParams(String(tokenCall[1].body)),
            )
            expect(tokenCall[1].method).toBe('POST')
            expect(body).toEqual({
                grant_type: 'authorization_code',
                code: 'secret-code',
                client_id: 'client-id',
                client_secret: 'client-secret',
                redirect_uri: `http://localhost:5600${CALLBACK}`,
            })
            expect(
                createHash('sha256').update(verifier!).digest('base64url'),
            ).toBe(url.searchParams.get('code_challenge'))
            expect(
                new Headers(profileCall[1].headers).get('authorization'),
            ).toBe('Bearer secret-access-token')
        })

        it('gives each Google request 10 seconds', async () => {
            const timeout = jest.spyOn(AbortSignal, 'timeout')

            await signIn()

            expect(timeout.mock.calls).toEqual([[10_000], [10_000]])
            const signals = fetchMock.mock.calls.map(([, init]) => init.signal)
            expect(signals).toEqual(timeout.mock.results.map((r) => r.value))
        })

        it('comes back to a page with a Bangla address', async () => {
            const response = await signIn('/courses/আমার-কোর্স')

            expect(response.headers.location).toBe(
                SITE + encodeURI('/courses/আমার-কোর্স'),
            )
        })

        it('goes to /courses for an unsafe returnTo', async () => {
            const response = await signIn('//evil.com')

            expect(response.headers.location).toBe(`${SITE}/courses`)
        })

        it('checks the returnTo inside the cookie again', async () => {
            const { state, cookie } = await begin('/courses/a')
            const evil = Buffer.from('/admin').toString('base64url')
            const changed = cookie.replace(/[^.]*$/, evil)

            const response = await callback(
                { state, code: 'secret-code' },
                changed,
            )

            expect(getCookie(response, 'studentSession')).toBeTruthy()
            expect(response.headers.location).toBe(`${SITE}/courses`)
        })

        it('refreshes name and avatar of a returning student', async () => {
            await signIn()
            fakeGoogle({
                user: {
                    ...GOOGLE_USER,
                    email: 'new@example.com',
                    name: 'Rahim Uddin',
                    picture: 'https://lh3.googleusercontent.com/b',
                },
            })

            const response = await signIn()

            expect(getCookie(response, 'studentSession')).toBeTruthy()
            expect(await identities().count()).toBe(1)
            const [student, ...others] = await students().find()
            expect(others).toEqual([])
            expect(student).toMatchObject({
                email: 'rahim@example.com',
                name: 'Rahim Uddin',
                avatarUrl: 'https://lh3.googleusercontent.com/b',
            })
        })

        it('keeps a name that was typed at signup', async () => {
            await students().save({
                email: 'rahim@example.com',
                name: 'আব্দুর রহিম',
                firstName: 'আব্দুর',
                lastName: 'রহিম',
                avatarUrl: null,
            })

            await signIn()
            await signIn()

            const [student, ...others] = await students().find()
            expect(others).toEqual([])
            expect(student).toMatchObject({
                name: 'আব্দুর রহিম',
                avatarUrl: GOOGLE_USER.picture,
            })
        })

        it('links a student with the same email in other letters', async () => {
            const { id } = await students().save({
                email: 'rahim@example.com',
                name: 'Rahim',
                avatarUrl: null,
            })

            await signIn()

            expect(await students().count()).toBe(1)
            const linked = await identities().find()
            expect(linked.map((i) => i.studentId)).toEqual([id])
        })
    })

    describe('refusals', () => {
        const noStudent = async () => expect(await students().count()).toBe(0)

        it.each([false, undefined, 'false'])(
            'refuses an email with email_verified %s',
            async (email_verified) => {
                fakeGoogle({ user: { ...GOOGLE_USER, email_verified } })

                await expectRefused(await signIn(LESSON))
                await noStudent()
            },
        )

        it('refuses an unverified email of a known Google id', async () => {
            await new StudentService(connection).signIn('google', PROFILE)
            fakeGoogle({ user: { ...GOOGLE_USER, email_verified: false } })

            await expectRefused(await signIn(LESSON))
        })

        it.each(['wrong', '', 'x'.repeat(43)])(
            'refuses the state "%s"',
            async (state) => {
                const { cookie } = await begin(LESSON)

                await expectRefused(
                    await callback({ state, code: 'secret-code' }, cookie),
                )
                await noStudent()
                expect(fetchMock).not.toHaveBeenCalled()
            },
        )

        it('refuses a callback without a state', async () => {
            const { cookie } = await begin(LESSON)

            await expectRefused(await callback({ code: 'secret-code' }, cookie))
            expect(fetchMock).not.toHaveBeenCalled()
        })

        it.each([
            ['no', undefined],
            ['an empty', 'studentOAuth='],
            ['a broken', 'studentOAuth=a'],
            ['a JSON', 'studentOAuth=j%3A%7B%22a%22%3A1%7D'],
        ])('refuses %s state cookie', async (_name, cookie) => {
            const { state } = await begin(LESSON)

            // The page to return to was in the cookie, so it is lost.
            await expectRefused(
                await callback({ state, code: 'secret-code' }, cookie),
                '/courses',
            )
            await noStudent()
            expect(fetchMock).not.toHaveBeenCalled()
        })

        it('refuses an empty state with an empty state in the cookie', async () => {
            await expectRefused(
                await callback(
                    { state: '', code: 'secret-code' },
                    'studentOAuth=..',
                ),
                '/courses',
            )
            expect(fetchMock).not.toHaveBeenCalled()
        })

        it('refuses a cancelled sign-in', async () => {
            const { state, cookie } = await begin(LESSON)

            await expectRefused(
                await callback({ state, error: 'access_denied' }, cookie),
            )
            await noStudent()
            expect(fetchMock).not.toHaveBeenCalled()
        })

        const down = () => {
            throw new TypeError('fetch failed')
        }

        it.each([
            [
                'a refused token request',
                {
                    token: () =>
                        Response.json(
                            { access_token: 'secret-access-token' },
                            { status: 400 },
                        ),
                },
            ],
            ['no access token', { token: () => Response.json({}) }],
            [
                'a token answer that is not JSON',
                { token: () => new Response('secret-access-token') },
            ],
            ['an unreachable token endpoint', { token: down }],
            [
                'a refused profile request',
                {
                    profile: () => Response.json(GOOGLE_USER, { status: 500 }),
                },
            ],
            ['a null profile', { profile: () => Response.json(null) }],
            ['a profile without id', { user: { ...GOOGLE_USER, sub: '' } }],
            [
                'a profile without email',
                { user: { ...GOOGLE_USER, email: undefined } },
            ],
        ])('refuses %s', async (_name, google) => {
            const error = jest.spyOn(logger, 'error')
            fakeGoogle(google)

            await expectRefused(await signIn(LESSON))
            await noStudent()
            expect(error).not.toHaveBeenCalled()
        })
    })

    describe('failures', () => {
        it('logs a failed lookup and goes to the login page', async () => {
            const error = jest.spyOn(logger, 'error')
            jest.spyOn(connection, 'transaction').mockRejectedValue(
                new Error('database is down'),
            )

            await expectRefused(await signIn(LESSON))

            expect(error).toHaveBeenCalledTimes(1)
        })

        it('logs a session that cannot be saved', async () => {
            const error = jest.spyOn(logger, 'error')
            jest.spyOn(connection.manager, 'insert').mockRejectedValue(
                new Error('database is down'),
            )

            await expectRefused(await signIn(LESSON))

            expect(error).toHaveBeenCalledTimes(1)
        })

        it('keeps secrets and personal data out of the logs', async () => {
            const logs = [
                jest.spyOn(logger, 'warn'),
                jest.spyOn(logger, 'error'),
            ]
            const { state, cookie } = await begin(LESSON)
            const attempt = () =>
                callback({ state, code: 'secret-code' }, cookie)
            const secrets = [
                'secret-',
                'rahim',
                'google-1',
                state,
                ...cookie.split('=')[1]!.split('.'),
            ]

            fakeGoogle({ token: () => new Response('secret-access-token') })
            await attempt()
            fakeGoogle({ user: { ...GOOGLE_USER, email_verified: false } })
            await attempt()
            fakeGoogle()
            jest.spyOn(connection, 'transaction').mockRejectedValue(
                Object.assign(new Error('Key (email)=(rahim@example.com)'), {
                    detail: 'rahim@example.com',
                }),
            )
            await attempt()

            const calls = logs.flatMap((log) => log.mock.calls)
            expect(calls).toHaveLength(3)
            const text = JSON.stringify(calls).toLowerCase()
            const leaked = secrets.filter((s) => text.includes(s.toLowerCase()))
            expect(leaked).toEqual([])
        })
    })

    describe('StudentService.signIn', () => {
        const signInAs = (overrides: Partial<OAuthProfile> = {}) =>
            new StudentService(connection).signIn('google', {
                ...PROFILE,
                ...overrides,
            })

        /** Opens two connections, so both sign-ins really overlap. */
        const warmUp = () =>
            Promise.all([
                connection.query('SELECT pg_sleep(0.05)'),
                connection.query('SELECT pg_sleep(0.05)'),
            ])

        it('returns the student with a lowercase email', async () => {
            expect((await signInAs()).email).toBe('rahim@example.com')
        })

        it('makes one student from two first sign-ins at once', async () => {
            await warmUp()

            const [first, second] = await Promise.all([signInAs(), signInAs()])

            expect(first.id).toBe(second.id)
            expect(await students().count()).toBe(1)
            expect(await identities().count()).toBe(1)
        })

        it('links once when two sign-ins find the same email', async () => {
            const { id } = await students().save({
                email: 'rahim@example.com',
                name: 'Rahim',
                avatarUrl: PROFILE.avatarUrl,
            })
            await warmUp()

            const both = await Promise.all([signInAs(), signInAs()])

            expect(both.map((student) => student.id)).toEqual([id, id])
            expect(await identities().count()).toBe(1)
        })

        it('saves nothing when the identity cannot be saved', async () => {
            await expect(
                signInAs({ providerUserId: 'x'.repeat(256) }),
            ).rejects.toThrow()

            expect(await students().count()).toBe(0)
        })

        it.each([
            ['blank', '  ', 'rahim'],
            ['padded', '  Karim ', 'Karim'],
            ['too long', '😀'.repeat(201), '😀'.repeat(200)],
        ])('cleans a %s name', async (_name, name, expected) => {
            await signInAs({ name })

            const [student] = await students().find()
            expect(student!.name).toBe(expected)
        })

        it.each([
            ['with http', 'http://example.com/a.png'],
            ['with a script', 'javascript:alert(1)'],
            ['that is no URL', 'not a url'],
            ['that is empty', ''],
            ['that is too long', `https://example.com/${'a'.repeat(2048)}`],
            ['that is missing', null],
        ])('drops an avatar %s', async (_name, avatarUrl) => {
            expect((await signInAs({ avatarUrl })).avatarUrl).toBeNull()
        })
    })
})
