import { expressjwt } from 'express-jwt'
import { Request } from 'express'
import { Config } from '../../config'
import { AuthCookie, IRefreshTokenPayload } from '../types'
import { AppDataSource } from '../../config/data-source'
import { RefreshToken } from '../../modules/auth/refresh-token.entity'
import logger from '../../config/logger'

type RefreshPayload = IRefreshTokenPayload & { sub?: string }

/**
 * Verifies the refresh token cookie and rejects it if it is no longer
 * stored in the database (logged out or already rotated).
 */
export default expressjwt({
    secret: Config.REFRESH_TOKEN_SECRET,
    algorithms: ['HS256'],
    getToken: (req: Request) => (req.cookies as AuthCookie).refreshToken,

    isRevoked: async (req: Request, token) => {
        const payload = token?.payload as RefreshPayload | undefined
        try {
            const refreshToken = await AppDataSource.getRepository(
                RefreshToken,
            ).findOne({
                where: {
                    id: Number(payload?.id),
                    user: { id: Number(payload?.sub) },
                },
            })
            return refreshToken === null
        } catch (err) {
            logger.error('Error checking if refresh token is revoked', {
                id: payload?.id,
                error: err instanceof Error ? err.message : 'Unknown error',
            })
            return true
        }
    },
})
