import type { Config as ConfigValues } from '../../src/config'

// Only the values set here count, not the env files on this machine.
jest.mock('dotenv', () => ({ config: jest.fn() }))

const REQUIRED = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'user',
    DB_PASSWORD: 'secret',
    DB_NAME: 'pms_config_test',
    ACCESS_TOKEN_SECRET: 'access',
    REFRESH_TOKEN_SECRET: 'refresh',
}

/** Loads the config module again with only the given env variables. */
const loadConfig = (env: Record<string, string>) => {
    process.env = { ...REQUIRED, ...env }
    let loaded: typeof ConfigValues | undefined
    jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        loaded = (
            require('../../src/config') as { Config: typeof ConfigValues }
        ).Config
    })
    return loaded
}

describe('Config', () => {
    const originalEnv = process.env

    afterEach(() => {
        process.env = originalEnv
    })

    it.each(['dev', 'test'])('has local defaults in %s', (NODE_ENV) => {
        expect(loadConfig({ NODE_ENV, GOOGLE_CLIENT_ID: 'id' })).toMatchObject({
            FRONTEND_URL: 'http://localhost:5173',
            GOOGLE_REDIRECT_URI:
                'http://localhost:5600/api/v1/student-auth/google/callback',
        })
    })

    it('requires FRONTEND_URL in production', () => {
        expect(() => loadConfig({ NODE_ENV: 'prod' })).toThrow(
            'Missing required env variable: FRONTEND_URL',
        )
    })

    it('requires GOOGLE_REDIRECT_URI in production with Google sign-in', () => {
        const env = { NODE_ENV: 'prod', FRONTEND_URL: 'https://example.com/' }

        expect(() => loadConfig({ ...env, GOOGLE_CLIENT_ID: 'id' })).toThrow(
            'Missing required env variable: GOOGLE_REDIRECT_URI',
        )
        expect(loadConfig(env)).toMatchObject({
            FRONTEND_URL: 'https://example.com',
        })
        expect(
            loadConfig({
                ...env,
                GOOGLE_CLIENT_ID: 'id',
                GOOGLE_REDIRECT_URI: 'https://api.example.com/callback',
            }),
        ).toMatchObject({
            GOOGLE_REDIRECT_URI: 'https://api.example.com/callback',
        })
    })

    describe('SMTP', () => {
        const SMTP = {
            SMTP_HOST: 'smtp.example.com',
            SMTP_PORT: '465',
            SMTP_USER: 'mailer',
            SMTP_PASSWORD: 'secret',
            MAIL_FROM: 'Site <no-reply@example.com>',
        }

        it('is null without any value', () => {
            expect(loadConfig({ NODE_ENV: 'dev' })?.SMTP).toBeNull()
        })

        it('has every value', () => {
            expect(loadConfig({ NODE_ENV: 'dev', ...SMTP })?.SMTP).toEqual({
                host: 'smtp.example.com',
                port: 465,
                user: 'mailer',
                password: 'secret',
                from: 'Site <no-reply@example.com>',
            })
        })

        it.each(Object.keys(SMTP))('names a missing %s', (name) => {
            expect(() =>
                loadConfig({ NODE_ENV: 'dev', ...SMTP, [name]: '' }),
            ).toThrow(`Missing required env variable: ${name}`)
        })

        it('refuses a port that is no number', () => {
            expect(() =>
                loadConfig({ NODE_ENV: 'dev', ...SMTP, SMTP_PORT: 'smtp' }),
            ).toThrow('SMTP_PORT must be a port number')
        })
    })
})
