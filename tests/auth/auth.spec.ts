import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { RefreshToken } from '../../src/modules/auth/refresh-token.entity'
import {
    OWNER,
    createOwner,
    getCookie,
    loginAsOwner,
    resetDatabase,
} from '../utils'

describe('Auth', () => {
    let connection: DataSource

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
    })

    afterAll(async () => {
        await connection.destroy()
    })

    describe('POST /api/v1/auth/login', () => {
        it('logs in with correct credentials and sets both cookies', async () => {
            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({
                    email: OWNER.email.toUpperCase(),
                    password: OWNER.password,
                })

            expect(response.statusCode).toBe(200)
            expect(getCookie(response, 'accessToken')).toBeTruthy()
            expect(getCookie(response, 'refreshToken')).toBeTruthy()
            expect(await connection.getRepository(RefreshToken).count()).toBe(1)
        })

        it('rejects a wrong password with 400', async () => {
            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: OWNER.email, password: 'wrong-password' })

            expect(response.statusCode).toBe(400)
            expect(getCookie(response, 'accessToken')).toBeNull()
        })

        it('rejects an unknown email with 400', async () => {
            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: 'nobody@example.com', password: OWNER.password })

            expect(response.statusCode).toBe(400)
        })

        it('validates the body', async () => {
            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: 'not-an-email' })

            expect(response.statusCode).toBe(400)
            expect(response.body.errors.length).toBeGreaterThan(0)
        })
    })

    describe('POST /api/v1/auth/register', () => {
        it('does not exist', async () => {
            const response = await request(app)
                .post('/api/v1/auth/register')
                .send({ ...OWNER, email: 'attacker@example.com' })

            expect(response.statusCode).toBe(404)
        })
    })

    describe('GET /api/v1/auth/self', () => {
        it('returns the owner without the password', async () => {
            const { cookies } = await loginAsOwner()
            const response = await request(app)
                .get('/api/v1/auth/self')
                .set('Cookie', cookies)

            expect(response.statusCode).toBe(200)
            expect(response.body.email).toBe(OWNER.email)
            expect(response.body).not.toHaveProperty('password')
        })

        it('accepts a Bearer token', async () => {
            const { accessToken } = await loginAsOwner()
            const response = await request(app)
                .get('/api/v1/auth/self')
                .set('Authorization', `Bearer ${accessToken}`)

            expect(response.statusCode).toBe(200)
        })

        it('returns 401 without a token', async () => {
            const response = await request(app).get('/api/v1/auth/self')
            expect(response.statusCode).toBe(401)
        })
    })

    describe('POST /api/v1/auth/refresh', () => {
        it('rotates the refresh token', async () => {
            const { cookies, refreshToken } = await loginAsOwner()
            const response = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Cookie', cookies)

            expect(response.statusCode).toBe(200)
            const newRefreshToken = getCookie(response, 'refreshToken')
            expect(newRefreshToken).toBeTruthy()
            expect(newRefreshToken).not.toBe(refreshToken)

            // The old refresh token can not be used again.
            const reuse = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Cookie', cookies)
            expect(reuse.statusCode).toBe(401)
        })
    })

    describe('POST /api/v1/auth/logout', () => {
        it('revokes the refresh token and clears cookies', async () => {
            const { cookies } = await loginAsOwner()
            const response = await request(app)
                .post('/api/v1/auth/logout')
                .set('Cookie', cookies)

            expect(response.statusCode).toBe(200)
            expect(await connection.getRepository(RefreshToken).count()).toBe(0)

            const refresh = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Cookie', cookies)
            expect(refresh.statusCode).toBe(401)
        })
    })
})
