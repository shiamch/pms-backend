import { createHash } from 'node:crypto'
import { Request } from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { Config } from '../../config'

/**
 * Limits login attempts per IP to slow down password guessing.
 * 5 attempts per 15 minutes; successful logins are not counted.
 */
export const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Config.NODE_ENV === 'test' ? 1000 : 5,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        errors: [{ msg: 'Too many login attempts, try again later.' }],
    },
})

/**
 * Limits student sign-in requests per IP: 30 per 15 minutes. One sign-in
 * takes two, the start and the callback.
 */
export const studentAuthRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Config.NODE_ENV === 'test' ? 1000 : 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        errors: [{ msg: 'Too many sign-in attempts, try again later.' }],
    },
})

/** Settings of every limit on student email sign-in. */
const studentEmailLimit = {
    windowMs: 15 * 60 * 1000,
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    message: {
        errors: [{ msg: 'Too many attempts, try again later.' }],
    },
}

/**
 * The same key for every spelling of an email that opens the same account.
 * Hashed, as the text is not checked yet and may be very long.
 */
const emailKey = (req: Request) => {
    const email = (req.body as { email?: unknown } | undefined)?.email
    const text = typeof email === 'string' ? email.trim().toLowerCase() : ''
    const hash = createHash('sha256').update(text).digest('base64url')
    return `${ipKeyGenerator(req.ip ?? '')} ${hash}`
}

/** Limits signup, code and password requests per IP: 30 per 15 minutes. */
export const studentCodeRateLimiter = rateLimit({
    ...studentEmailLimit,
    limit: Config.NODE_ENV === 'test' ? 1000 : 30,
})

/** Limits failed password sign-ins per IP: 50 per 15 minutes. */
export const studentPasswordIpRateLimiter = rateLimit({
    ...studentEmailLimit,
    limit: Config.NODE_ENV === 'test' ? 1000 : 50,
    skipSuccessfulRequests: true,
})

/** Limits failed password sign-ins per email and IP: 10 per 15 minutes. */
export const studentPasswordRateLimiter = rateLimit({
    ...studentEmailLimit,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: emailKey,
})

/**
 * Limits mails asked for per email and IP: 3 a day. Without it one visitor
 * could use up the mails of the day of someone else.
 */
export const studentMailRateLimiter = rateLimit({
    ...studentEmailLimit,
    windowMs: 24 * 60 * 60 * 1000,
    limit: 3,
    skipFailedRequests: true,
    keyGenerator: emailKey,
})
