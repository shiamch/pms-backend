import { NextFunction, Request, Response } from 'express'
import { validationResult } from 'express-validator'

/**
 * Sends a 400 with the express-validator errors if any validator
 * that ran before this middleware failed.
 */
export const validateRequest = (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
        res.status(400).json({ errors: result.array() })
        return
    }
    next()
}
