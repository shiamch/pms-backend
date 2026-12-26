import { NextFunction, Request, Response } from 'express'
import createHttpError from 'http-errors'
import { AppDataSource } from '../../config/data-source'
import { SessionService } from './session.service'
import { getStudentToken, setStudentCookie } from './student-cookies'
import { Student } from './student.entity'

/** Request after `loadStudent` has run. */
export interface StudentRequest extends Request {
    student?: Student
}

const sessionService = new SessionService(AppDataSource)

/**
 * Sets `req.student` when the session cookie is valid. A missing or bad cookie
 * just leaves it unset; a database failure is still an error.
 */
export const loadStudent = async (
    req: StudentRequest,
    res: Response,
    next: NextFunction,
) => {
    const token = getStudentToken(req)
    if (!token) return next()

    const session = await sessionService.findStudent(token)
    if (!session) return next()

    if (session.extended) setStudentCookie(res, token)
    req.student = session.student
    next()
}

/** Stops with a 401 unless `loadStudent` found a student. */
export const requireStudent = (
    req: StudentRequest,
    res: Response,
    next: NextFunction,
) => {
    if (!req.student) return next(createHttpError(401, 'Sign in to continue'))
    next()
}
