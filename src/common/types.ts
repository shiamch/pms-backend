import { Request } from 'express'

/** Data stored inside the access token. */
export interface AccessTokenPayload {
    sub: string
    firstName: string
    lastName: string
    email: string
}

/** Request after `authenticate` (or a refresh token check) has run. */
export interface AuthRequest extends Request {
    auth: AccessTokenPayload & {
        /** Refresh token id, only present on refresh token payloads. */
        id?: string
    }
}

export type AuthCookie = {
    accessToken?: string
    refreshToken?: string
}

export interface IRefreshTokenPayload {
    id: string
}

export interface PaginationQuery {
    currentPage: number
    perPage: number
}

export interface Paginated<T> {
    data: T[]
    total: number
    currentPage: number
    perPage: number
}
