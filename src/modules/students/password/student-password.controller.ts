import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import { SessionService } from '../session.service'
import {
    clearTicketCookie,
    getTicket,
    setStudentCookie,
    setTicketCookie,
} from '../student-cookies'
import { publicStudent, Student } from '../student.entity'
import { SignUpInput, StudentAccountService } from './student-account.service'

/** HTTP handlers for signing up and in with an email and a password. */
export class StudentPasswordController {
    constructor(
        private readonly accountService: StudentAccountService,
        private readonly sessionService: SessionService,
    ) {}

    signUp = async (req: Request, res: Response) => {
        const input = matchedData<SignUpInput>(req)
        setTicketCookie(res, await this.accountService.startSignUp(input))
        res.status(202).json({})
    }

    verifySignUp = async (req: Request, res: Response) => {
        const { code } = matchedData<{ code: string }>(req)
        const student = await this.accountService.finishSignUp(
            getTicket(req),
            code,
        )
        clearTicketCookie(res)
        await this.answerSignedIn(res, student)
    }

    signIn = async (req: Request, res: Response) => {
        const { email, password } = matchedData<{
            email: string
            password: string
        }>(req)
        const { student, token } = await this.accountService.signIn(
            email,
            password,
        )
        setStudentCookie(res, token)
        res.json({ student: publicStudent(student) })
    }

    resendCode = async (req: Request, res: Response) => {
        const ticket = getTicket(req)
        const { send } = await this.accountService.resend(ticket)
        setTicketCookie(res, ticket!)
        res.status(202).json({})
        await send()
    }

    forgotPassword = async (req: Request, res: Response) => {
        const { email } = matchedData<{ email: string }>(req)
        const { ticket, send } = await this.accountService.startReset(email)
        setTicketCookie(res, ticket)
        res.status(202).json({})
        await send()
    }

    resetPassword = async (req: Request, res: Response) => {
        const { code, password } = matchedData<{
            code: string
            password: string
        }>(req)
        const student = await this.accountService.finishReset(
            getTicket(req),
            code,
            password,
        )
        clearTicketCookie(res)
        await this.answerSignedIn(res, student)
    }

    private answerSignedIn = async (res: Response, student: Student) => {
        setStudentCookie(res, await this.sessionService.create(student.id))
        res.json({ student: publicStudent(student) })
    }
}
