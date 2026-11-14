import { expressjwt } from 'express-jwt'
import { Request } from 'express'
import { Config } from '../../config'
import { AuthCookie } from '../types'

/** Verifies the refresh token cookie without checking the database. */
export default expressjwt({
    secret: Config.REFRESH_TOKEN_SECRET,
    algorithms: ['HS256'],
    getToken: (req: Request) => (req.cookies as AuthCookie).refreshToken,
})
