import express from 'express'
import { validateRequest } from '../../common/middlewares/validateRequest'
import { AppDataSource } from '../../config/data-source'
import { CourseService } from '../courses/course.service'
import { LessonService } from '../courses/lesson.service'
import { loadStudent, requireStudent } from './loadStudent'
import { ProgressService } from './progress.service'
import { SessionService } from './session.service'
import { StudentController } from './student.controller'
import { lessonIdValidator } from './student.validators'

const studentController = new StudentController(
    new SessionService(AppDataSource),
    new ProgressService(
        AppDataSource,
        new LessonService(AppDataSource),
        new CourseService(AppDataSource),
    ),
)

/** Mounted at /api/v1/student. Signed in with the `studentSession` cookie. */
const studentRouter = express.Router()
const signedIn = [loadStudent, requireStudent]

studentRouter.get('/self', loadStudent, studentController.self)
// No `loadStudent`: it must not extend the session that is being ended.
studentRouter.post('/logout', studentController.logout)
studentRouter.get(
    '/courses/:slug/progress',
    signedIn,
    studentController.progress,
)
studentRouter.put(
    '/lessons/:id/completion',
    signedIn,
    lessonIdValidator,
    validateRequest,
    studentController.complete,
)
studentRouter.delete(
    '/lessons/:id/completion',
    signedIn,
    lessonIdValidator,
    validateRequest,
    studentController.uncomplete,
)

export default studentRouter
