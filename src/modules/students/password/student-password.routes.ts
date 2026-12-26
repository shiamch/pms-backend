import express from 'express'
import { mailer } from '../../../common/mail/mailer'
import {
    studentCodeRateLimiter,
    studentMailRateLimiter,
    studentPasswordIpRateLimiter,
    studentPasswordRateLimiter,
} from '../../../common/middlewares/rateLimiters'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { SessionService } from '../session.service'
import { EmailCodeService } from './email-code.service'
import { PasswordService } from './password.service'
import { StudentAccountService } from './student-account.service'
import { StudentPasswordController } from './student-password.controller'
import {
    forgotValidator,
    resetValidator,
    signInValidator,
    signUpValidator,
    verifyValidator,
} from './student-password.validators'

const sessionService = new SessionService(AppDataSource)
const controller = new StudentPasswordController(
    new StudentAccountService(
        AppDataSource,
        new EmailCodeService(AppDataSource),
        new PasswordService(),
        sessionService,
        mailer,
        logger,
    ),
    sessionService,
)

/** Mounted at /api/v1/student-auth, beside the Google routes. */
const studentPasswordRouter = express.Router()

studentPasswordRouter.post(
    '/signup',
    studentCodeRateLimiter,
    signUpValidator,
    validateRequest,
    studentMailRateLimiter,
    controller.signUp,
)
studentPasswordRouter.post(
    '/signup/verify',
    studentCodeRateLimiter,
    verifyValidator,
    validateRequest,
    controller.verifySignUp,
)
studentPasswordRouter.post(
    '/code/resend',
    studentCodeRateLimiter,
    controller.resendCode,
)
studentPasswordRouter.post(
    '/signin',
    studentPasswordIpRateLimiter,
    studentPasswordRateLimiter,
    signInValidator,
    validateRequest,
    controller.signIn,
)
studentPasswordRouter.post(
    '/password/forgot',
    studentCodeRateLimiter,
    forgotValidator,
    validateRequest,
    studentMailRateLimiter,
    controller.forgotPassword,
)
studentPasswordRouter.post(
    '/password/reset',
    studentCodeRateLimiter,
    resetValidator,
    validateRequest,
    controller.resetPassword,
)

export default studentPasswordRouter
