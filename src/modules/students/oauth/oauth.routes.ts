import express from 'express'
import { studentAuthRateLimiter } from '../../../common/middlewares/rateLimiters'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { SessionService } from '../session.service'
import { StudentService } from '../student.service'
import { googleProvider } from './google.provider'
import { OAuthController } from './oauth.controller'

const googleController = new OAuthController(
    googleProvider,
    new StudentService(AppDataSource),
    new SessionService(AppDataSource),
    logger,
)

/** Mounted at /api/v1/student-auth. Every answer is a redirect. */
const studentAuthRouter = express.Router()

studentAuthRouter.use(studentAuthRateLimiter)
studentAuthRouter.get('/google', googleController.start)
studentAuthRouter.get('/google/callback', googleController.callback)

export default studentAuthRouter
