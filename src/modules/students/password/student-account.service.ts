import createHttpError from 'http-errors'
import { DataSource, EntityManager } from 'typeorm'
import { Logger } from 'winston'
import { translateDbErrors } from '../../../common/dbErrors'
import { Mail, Mailer } from '../../../common/mail/mailer'
import { SessionService } from '../session.service'
import { Student } from '../student.entity'
import { cleanName } from '../student.service'
import { EmailCodeService } from './email-code.service'
import { accountExistsMail, resetMail, signUpMail } from './mails'
import { PasswordService } from './password.service'

/** What someone types to sign up. The email is lowercase. */
export interface SignUpInput {
    firstName: string
    lastName: string
    email: string
    password: string
}

const wrongPassword = () => createHttpError(400, 'Email or password is wrong')

const mailUnavailable = () => createHttpError(503, 'Mail cannot be sent now')

/**
 * Student accounts with an email and a password. Nothing here tells whether an
 * email has an account, except to someone who proved that it is theirs.
 */
export class StudentAccountService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly codeService: EmailCodeService,
        private readonly passwordService: PasswordService,
        private readonly sessionService: SessionService,
        private readonly mailer: Mailer,
        private readonly logger: Logger,
    ) {}

    private get students() {
        return this.dataSource.getRepository(Student)
    }

    /** Sends a code for a new account. Returns the ticket of the request. */
    startSignUp = async ({
        password,
        ...details
    }: SignUpInput): Promise<string> => {
        this.assertMailer()
        const { ticket, code } = await this.codeService.start({
            ...details,
            purpose: 'signup',
            passwordHash: await this.passwordService.hash(password),
        })
        try {
            await this.sendSignUpMail(details.email, code)
        } catch (err) {
            await this.codeService.cancel(ticket)
            throw err
        }
        return ticket
    }

    /** Creates the student once the code is right. */
    finishSignUp = async (
        ticket: string | undefined,
        code: string,
    ): Promise<Student> => {
        const request = await this.codeService.check(ticket, code, 'signup')
        const { email, firstName, lastName, passwordHash } = request
        const create = this.dataSource.transaction(async (manager) => {
            await this.codeService.use(request, manager)
            return manager.save(Student, {
                email,
                firstName,
                lastName,
                passwordHash,
                name: cleanName(`${firstName} ${lastName}`, email),
                avatarUrl: null,
            })
        })
        return translateDbErrors(create, {
            unique: createHttpError(409, 'This account exists, sign in'),
        })
    }

    /** Opens a session for the student with this email and password. */
    signIn = async (
        email: string,
        password: string,
    ): Promise<{ student: Student; token: string }> => {
        const student = await this.students
            .createQueryBuilder('student')
            .addSelect('student.passwordHash')
            .where({ email })
            .getOne()
        const isRight = await this.passwordService.matches(
            password,
            student?.passwordHash,
        )
        if (!student || !isRight) throw wrongPassword()
        return { student, token: await this.openSession(student) }
    }

    /**
     * Prepares a code for a new password. The mail goes out in `send`, to be
     * called after answering: only a known email gets one, and waiting for it
     * would show.
     */
    startReset = async (
        email: string,
    ): Promise<{ ticket: string; send: () => Promise<void> }> => {
        this.assertMailer()
        const { ticket, code } = await this.codeService.start({
            purpose: 'reset',
            email,
        })
        return { ticket, send: () => this.sendResetMail(email, code) }
    }

    /** Sets a new password once the code is right, and ends every session. */
    finishReset = async (
        ticket: string | undefined,
        code: string,
        password: string,
    ): Promise<Student> => {
        const request = await this.codeService.check(ticket, code, 'reset')
        const passwordHash = await this.passwordService.hash(password)
        return this.dataSource.transaction(async (manager) => {
            await this.codeService.lockEmail(request.email, manager)
            await this.codeService.use(request, manager)
            await this.codeService.expireResets(request.email, manager)
            return this.replacePassword(manager, request.email, passwordHash)
        })
    }

    /** Makes a new code for the same request. `send` as in `startReset`. */
    resend = async (
        ticket: string | undefined,
    ): Promise<{ send: () => Promise<void> }> => {
        this.assertMailer()
        const { request, code } = await this.codeService.resend(ticket ?? '')
        if (request.purpose === 'reset') {
            return { send: () => this.sendResetMail(request.email, code) }
        }
        await this.sendSignUpMail(request.email, code)
        return { send: () => Promise.resolve() }
    }

    /**
     * Comparing takes a while, and a reset in the meantime ends all sessions.
     * The lock makes the two wait for each other, so none is opened after it.
     */
    private openSession = ({ id, passwordHash }: Student): Promise<string> =>
        this.dataSource.transaction(async (manager) => {
            const isCurrent = await manager.findOne(Student, {
                where: { id, passwordHash: passwordHash! },
                lock: { mode: 'pessimistic_write' },
            })
            if (!isCurrent) throw wrongPassword()
            return this.sessionService.create(id, manager)
        })

    private replacePassword = async (
        manager: EntityManager,
        email: string,
        passwordHash: string,
    ): Promise<Student> => {
        const student = await manager.findOneBy(Student, { email })
        // Only by guessing the code of an email without an account.
        if (!student) throw createHttpError(410, 'This code cannot be used')
        await manager.update(Student, student.id, { passwordHash })
        await this.sessionService.deleteAll(student.id, manager)
        return student
    }

    private assertMailer = () => {
        if (!this.mailer.isConfigured()) throw mailUnavailable()
    }

    private send = async (mail: Mail) => {
        try {
            await this.mailer.send(mail)
        } catch (err) {
            this.logger.error('Student mail failed', {
                reason: err instanceof Error ? err.message : 'unknown',
            })
            throw mailUnavailable()
        }
    }

    private sendSignUpMail = async (email: string, code: string) => {
        const isKnown = await this.students.existsBy({ email })
        await this.send(
            isKnown ? accountExistsMail(email) : signUpMail(email, code),
        )
    }

    /** Never fails: the answer is already out. */
    private sendResetMail = async (email: string, code: string) => {
        try {
            if (!(await this.students.existsBy({ email }))) return
            await this.mailer.send(resetMail(email, code))
        } catch (err) {
            this.logger.error('Student reset mail failed', {
                reason: err instanceof Error ? err.message : 'unknown',
            })
        }
    }
}
