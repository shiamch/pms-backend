import { CookieOptions, Request, Response } from 'express'
import { Config } from '../../config'
import { CODE_TTL_MS } from './password/email-code.service'
import { SESSION_TTL_MS } from './session.service'

const COOKIE_NAME = 'studentSession'
const SIGN_IN_COOKIE_NAME = 'studentOAuth'
const TICKET_COOKIE_NAME = 'studentEmailCode'
const SIGN_IN_TTL_MS = 10 * 60 * 1000

// `lax`, not `strict`: the student stays signed in when following a link here.
const cookieOptions: CookieOptions = {
    domain: Config.MAIN_DOMAIN,
    sameSite: 'lax',
    httpOnly: true,
    secure: Config.NODE_ENV === 'prod',
}

const readCookie = (req: Request, name: string): string | undefined => {
    const value: unknown = (req.cookies as Record<string, unknown>)[name]
    // cookie-parser turns `j:` values into objects, which are not tokens.
    return typeof value === 'string' && value ? value : undefined
}

/** The session token sent by the browser, if it sent a usable one. */
export const getStudentToken = (req: Request) => readCookie(req, COOKIE_NAME)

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

/** A sign-in that is waiting for the provider to send the browser back. */
export interface PendingSignIn {
    state: string
    codeVerifier: string
    returnTo: string
}

/**
 * Remembers a started sign-in in the browser. `lax` matters here: a `strict`
 * cookie would not be sent when the provider redirects back.
 */
export const setSignInCookie = (res: Response, pending: PendingSignIn) => {
    const returnTo = Buffer.from(pending.returnTo).toString('base64url')
    const value = [pending.state, pending.codeVerifier, returnTo].join('.')
    res.cookie(SIGN_IN_COOKIE_NAME, value, {
        ...cookieOptions,
        maxAge: SIGN_IN_TTL_MS,
    })
}

/** The sign-in this browser started, if there is one. */
export const getSignIn = (req: Request): PendingSignIn | undefined => {
    const [state, codeVerifier, returnTo] =
        readCookie(req, SIGN_IN_COOKIE_NAME)?.split('.') ?? []
    if (!state || !codeVerifier || !returnTo) return undefined
    return {
        state,
        codeVerifier,
        returnTo: Buffer.from(returnTo, 'base64url').toString(),
    }
}

/** Forgets the started sign-in. */
export const clearSignInCookie = (res: Response) => {
    res.clearCookie(SIGN_IN_COOKIE_NAME, cookieOptions)
}

/** Remembers which emailed code this browser asked for. */
export const setTicketCookie = (res: Response, ticket: string) => {
    res.cookie(TICKET_COOKIE_NAME, ticket, {
        ...cookieOptions,
        maxAge: CODE_TTL_MS,
    })
}

/** The ticket of the emailed code this browser asked for, if there is one. */
export const getTicket = (req: Request) => readCookie(req, TICKET_COOKIE_NAME)

/** Forgets the emailed code this browser asked for. */
export const clearTicketCookie = (res: Response) => {
    res.clearCookie(TICKET_COOKIE_NAME, cookieOptions)
}
