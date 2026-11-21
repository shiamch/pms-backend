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

export const Config = {
    PORT: Number(process.env.PORT) || 5600,
    NODE_ENV: process.env.NODE_ENV || 'dev',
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
}
