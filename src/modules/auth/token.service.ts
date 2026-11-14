import { sign } from 'jsonwebtoken'
import { Repository } from 'typeorm'
import { Config } from '../../config'
import { RefreshToken } from './refresh-token.entity'
import { AccessTokenPayload } from '../../common/types'

const ISSUER = 'pms-backend'
export const REFRESH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 365 // 1 year
export const ACCESS_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 // 1 day

export class TokenService {
    constructor(
        private readonly refreshTokenRepository: Repository<RefreshToken>,
    ) {}

    /** Signs a short lived access token (HS256). */
    generateAccessToken = (payload: AccessTokenPayload) =>
        sign(payload, Config.ACCESS_TOKEN_SECRET, {
            algorithm: 'HS256',
            expiresIn: ACCESS_TOKEN_TTL_MS / 1000,
            issuer: ISSUER,
        })

    /** Signs a refresh token. `id` is the id of the stored refresh token row. */
    generateRefreshToken = (payload: AccessTokenPayload & { id: string }) =>
        sign(payload, Config.REFRESH_TOKEN_SECRET, {
            algorithm: 'HS256',
            expiresIn: REFRESH_TOKEN_TTL_MS / 1000,
            issuer: ISSUER,
            jwtid: payload.id,
        })

    /** Stores a refresh token row so it can be revoked later. */
    persistRefreshToken = (userId: number) =>
        this.refreshTokenRepository.save({
            user: { id: userId },
            expireAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        })

    /** Revokes a refresh token. */
    deleteRefreshToken = (tokenId: number) =>
        this.refreshTokenRepository.delete({ id: tokenId })
}
