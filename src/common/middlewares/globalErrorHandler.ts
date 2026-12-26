import { NextFunction, Request, Response } from 'express'
import createHttpError, { HttpError } from 'http-errors'
import { randomUUID } from 'node:crypto'
import { FieldError } from '../fieldError'
import logger from '../../config/logger'
import { Config } from '../../config'

/** Turns any unmatched route into a 404 error. */
export const notFoundHandler = (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    next(createHttpError(404, `Route not found: ${req.method} ${req.path}`))
}

/**
 * Express error handler. Logs 4xx as a warning and 5xx as an error with its
 * stack, under a reference id, and sends a consistent error response. A
 * `FieldError` is sent like a failed validator instead. 5xx messages and stacks are hidden in production.
 */
export const globalErrorHandler = (
    err: HttpError,
    req: Request,
    res: Response,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    next: NextFunction,
) => {
    const errorId = randomUUID()
    const statusCode = err.statusCode || err.status || 500
    const isProduction = Config.NODE_ENV === 'prod'
    const message = statusCode < 500 ? err.message : 'Internal server error'

    const logMeta = {
        id: errorId,
        statusCode,
        path: req.path,
        method: req.method,
    }

    // 4xx are expected client mistakes (no token, bad input): one warn line, no stack.
    if (statusCode < 500) {
        logger.warn(err.message, logMeta)
    } else {
        logger.error(err.message, { ...logMeta, error: err.stack })
    }

    if (err instanceof FieldError) {
        const { field: path, message: msg } = err
        res.status(statusCode).json({
            errors: [{ type: 'field', path, msg, location: 'body' }],
        })
        return
    }

    res.status(statusCode).json({
        errors: [
            {
                ref: errorId,
                type: err.name,
                msg: message,
                path: req.path,
                method: req.method,
                location: 'server',
                stack: isProduction ? null : err.stack,
            },
        ],
    })
}
