import { CookieOptions, Request, Response } from 'express'
import { Config } from '../../config'
import { SESSION_TTL_MS } from './session.service'

const COOKIE_NAME = 'studentSession'

// `lax`, not `strict`: the student stays signed in when following a link here.
const cookieOptions: CookieOptions = {
    domain: Config.MAIN_DOMAIN,
    sameSite: 'lax',
    httpOnly: true,
    secure: Config.NODE_ENV === 'prod',
}

/** The session token sent by the browser, if it sent a usable one. */
export const getStudentToken = (req: Request): string | undefined => {
    const value: unknown = (req.cookies as Record<string, unknown>)[COOKIE_NAME]
    // cookie-parser turns `j:` values into objects, which are not tokens.
    return typeof value === 'string' && value ? value : undefined
}

/** Sets the student session cookie. */
export const setStudentCookie = (res: Response, token: string) => {
    res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: SESSION_TTL_MS,
    })
}

/** Clears the student session cookie. */
export const clearStudentCookie = (res: Response) => {
    res.clearCookie(COOKIE_NAME, cookieOptions)
}
