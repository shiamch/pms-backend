import { expressjwt } from 'express-jwt'
import { Request } from 'express'
import { Config } from '../../config'
import { AuthCookie } from '../types'

/**
 * Reads the access token from the `Authorization: Bearer` header,
 * falling back to the `accessToken` cookie.
 */
const getAccessToken = (req: Request): string | undefined => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ')
    if (scheme === 'Bearer' && token && token !== 'undefined') {
        return token
    }
    return (req.cookies as AuthCookie).accessToken
}

/**
 * Verifies the access token. There is only one user (the owner),
 * so a valid token means the request comes from the admin.
 */
export default expressjwt({
    secret: Config.ACCESS_TOKEN_SECRET,
    algorithms: ['HS256'],
    getToken: getAccessToken,
})
