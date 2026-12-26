import { rateLimit } from 'express-rate-limit'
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
