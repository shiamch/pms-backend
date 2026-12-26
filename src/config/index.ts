import { config } from 'dotenv'
import path from 'path'

config({
    path: path.join(process.cwd(), `.env.${process.env.NODE_ENV || 'dev'}`),
    quiet: true,
})

/**
 * Reads a required env variable. Throws at startup if it is missing,
 * so a bad config fails fast instead of at the first request.
 */
const required = (name: string): string => {
    const value = process.env[name]
    if (!value) {
        throw new Error(`Missing required env variable: ${name}`)
    }
    return value
}

const NODE_ENV = process.env.NODE_ENV || 'dev'
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''

/**
 * Reads an address that has a localhost default for development and tests.
 * In production it is required, unless `needed` is false.
 */
const address = (name: string, localDefault: string, needed = true): string => {
    if (NODE_ENV === 'prod' && needed) return required(name)
    return process.env[name] || localDefault
}

export const Config = {
    PORT: Number(process.env.PORT) || 5600,
    NODE_ENV,
    DB_HOST: required('DB_HOST'),
    DB_PORT: Number(process.env.DB_PORT) || 5432,
    DB_USERNAME: required('DB_USERNAME'),
    DB_PASSWORD: required('DB_PASSWORD'),
    DB_NAME: required('DB_NAME'),
    ACCESS_TOKEN_SECRET: required('ACCESS_TOKEN_SECRET'),
    REFRESH_TOKEN_SECRET: required('REFRESH_TOKEN_SECRET'),
    CORS_ORIGINS: (process.env.CORS_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    MAIN_DOMAIN: process.env.MAIN_DOMAIN || 'localhost',
    /** Time zone that decides what "today" and "this month" mean for expenses. */
    APP_TIMEZONE: process.env.APP_TIMEZONE || 'Asia/Dhaka',
    /**
     * Address of the site; students are sent back here after sign-in.
     * Required in production.
     */
    FRONTEND_URL: address('FRONTEND_URL', 'http://localhost:5173').replace(
        /\/+$/,
        '',
    ),
    /** Optional: without the id and secret, Google sign-in is unavailable. */
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
    /** Required in production when `GOOGLE_CLIENT_ID` is set. */
    GOOGLE_REDIRECT_URI: address(
        'GOOGLE_REDIRECT_URI',
        'http://localhost:5600/api/v1/student-auth/google/callback',
        Boolean(GOOGLE_CLIENT_ID),
    ),
}
