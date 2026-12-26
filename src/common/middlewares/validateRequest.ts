import { NextFunction, Request, Response } from 'express'
import { validationResult } from 'express-validator'

/**
 * Sends a 400 with the express-validator errors if any validator
 * that ran before this middleware failed. Leaves out the refused value, which
 * can be a password.
 */
export const validateRequest = (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
        const errors = result
            .array()
            .map((error) => ({ ...error, value: undefined }))
        res.status(400).json({ errors })
        return
    }
    next()
}
