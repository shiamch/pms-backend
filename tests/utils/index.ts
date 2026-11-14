import bcrypt from 'bcrypt'
import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { User } from '../../src/modules/users/user.entity'

export const OWNER = {
    firstName: 'Test',
    lastName: 'Owner',
    email: 'owner@example.com',
    password: 'super-secret-password',
}

/** Drops and recreates the schema so each test starts clean. */
export const resetDatabase = async (connection: DataSource) => {
    await connection.dropDatabase()
    await connection.synchronize()
}

/** Inserts the owner account directly, the same way the seed script does. */
export const createOwner = async (connection: DataSource) =>
    connection.getRepository(User).save({
        ...OWNER,
        password: await bcrypt.hash(OWNER.password, 4),
    })

/** Reads a cookie value from a supertest response. */
export const getCookie = (
    response: request.Response,
    name: string,
): string | null => {
    const raw = response.headers['set-cookie'] as unknown as
        | string[]
        | undefined
    const found = (raw ?? []).find((c) => c.startsWith(`${name}=`))
    return found ? (found.split(';')[0]?.split('=')[1] ?? null) : null
}

/** Logs in as the owner and returns the cookies to send on later requests. */
export const loginAsOwner = async () => {
    const response = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: OWNER.email, password: OWNER.password })
    return {
        accessToken: getCookie(response, 'accessToken'),
        refreshToken: getCookie(response, 'refreshToken'),
        cookies: [
            `accessToken=${getCookie(response, 'accessToken')}`,
            `refreshToken=${getCookie(response, 'refreshToken')}`,
        ],
    }
}
