import { CookieOptions, Response } from 'express'
import { Config } from '../../config'
import { ACCESS_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS } from './token.service'

const baseCookieOptions: CookieOptions = {
    domain: Config.MAIN_DOMAIN,
    sameSite: 'strict',
    httpOnly: true,
    secure: Config.NODE_ENV === 'prod',
}

/** Sets the access and refresh token cookies. */
export const setAuthCookies = (
    res: Response,
    accessToken: string,
    refreshToken: string,
) => {
    res.cookie('accessToken', accessToken, {
        ...baseCookieOptions,
        maxAge: ACCESS_TOKEN_TTL_MS,
    })
    res.cookie('refreshToken', refreshToken, {
        ...baseCookieOptions,
        maxAge: REFRESH_TOKEN_TTL_MS,
    })
}

/** Clears both auth cookies. Options must match the ones used to set them. */
export const clearAuthCookies = (res: Response) => {
    res.clearCookie('accessToken', baseCookieOptions)
    res.clearCookie('refreshToken', baseCookieOptions)
}
