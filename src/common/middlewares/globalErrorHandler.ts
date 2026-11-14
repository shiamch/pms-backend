import { NextFunction, Request, Response } from 'express'
import createHttpError, { HttpError } from 'http-errors'
import { randomUUID } from 'node:crypto'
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
 * Express error handler. Logs the error with a reference id and sends a
 * consistent error response. 5xx messages and stacks are hidden in production.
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

    logger.error(err.message, {
        id: errorId,
        statusCode,
        error: err.stack,
        path: req.path,
        method: req.method,
    })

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
