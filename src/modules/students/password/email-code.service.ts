import createHttpError from 'http-errors'
import {
    createHash,
    randomBytes,
    randomInt,
    timingSafeEqual,
} from 'node:crypto'
import { DataSource, EntityManager, LessThan, MoreThan } from 'typeorm'
import { FieldError } from '../../../common/fieldError'
import { CodePurpose, StudentEmailCode } from './student-email-code.entity'

/** How long an emailed code can be used. */
export const CODE_TTL_MS = 15 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_ATTEMPTS = 5
const MAX_SENDS = 3
/** For all visitors together, so a stranger cannot flood an address. */
const MAX_SENDS_PER_DAY = 10

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

const hashCode = (ticket: string, code: string) => sha256(`${ticket}.${code}`)

const newCode = () => String(randomInt(1_000_000)).padStart(6, '0')

const newExpiry = () => new Date(Date.now() + CODE_TTL_MS)

const isSameHash = (a: string, b: string) =>
    timingSafeEqual(Buffer.from(a), Buffer.from(b))

const gone = () => createHttpError(410, 'This code cannot be used any more')

const tooManyMails = () =>
    createHttpError(429, 'Too many mails, try again later')

/** What waits for the code. Only a signup has details. */
export interface CodeRequest {
    purpose: CodePurpose
    /** Lowercase. */
    email: string
    firstName?: string
    lastName?: string
    passwordHash?: string
}

/**
 * Emailed codes. A code only works together with the ticket, a random cookie
 * of the browser that asked for it. Neither is stored readable.
 */
export class EmailCodeService {
    constructor(private readonly dataSource: DataSource) {}

    private get codes() {
        return this.dataSource.getRepository(StudentEmailCode)
    }

    /** Saves a request and returns its ticket and the code to send. */
    start = (request: CodeRequest): Promise<{ ticket: string; code: string }> =>
        this.dataSource.transaction(async (manager) => {
            await manager.delete(StudentEmailCode, {
                expiresAt: LessThan(new Date(Date.now() - DAY_MS)),
            })
            await this.assertMailAllowed(manager, request.email)

            const ticket = randomBytes(32).toString('base64url')
            const code = newCode()
            await manager.insert(StudentEmailCode, {
                ...request,
                ticketHash: sha256(ticket),
                codeHash: hashCode(ticket, code),
                expiresAt: newExpiry(),
            })
            return { ticket, code }
        })

    /** Replaces the code of a live request. It gets no new tries. */
    resend = (
        ticket: string,
    ): Promise<{ request: StudentEmailCode; code: string }> =>
        this.dataSource.transaction(async (manager) => {
            const request = await manager.findOneBy(StudentEmailCode, {
                ticketHash: sha256(ticket),
                expiresAt: MoreThan(new Date()),
                attempts: LessThan(MAX_ATTEMPTS),
            })
            if (!request) throw gone()
            await this.assertMailAllowed(manager, request.email)

            const code = newCode()
            const { affected } = await manager.update(
                StudentEmailCode,
                {
                    id: request.id,
                    sends: LessThan(MAX_SENDS),
                    // A reset may have ended it while this waited for the lock.
                    expiresAt: MoreThan(new Date()),
                },
                {
                    codeHash: hashCode(ticket, code),
                    expiresAt: newExpiry(),
                    sends: () => 'sends + 1',
                },
            )
            if (!affected) throw tooManyMails()
            return { request, code }
        })

    /**
     * The request that `code` belongs to. Counts the try before it compares, and
     * outside any transaction, so parallel guesses and later errors count too.
     */
    check = async (
        ticket: string | undefined,
        code: string,
        purpose: CodePurpose,
    ): Promise<StudentEmailCode> => {
        if (!ticket) throw gone()
        const live = {
            ticketHash: sha256(ticket),
            purpose,
            expiresAt: MoreThan(new Date()),
        }
        const { affected } = await this.codes.update(
            { ...live, attempts: LessThan(MAX_ATTEMPTS) },
            { attempts: () => 'attempts + 1' },
        )
        const request = affected ? await this.codes.findOneBy(live) : null
        if (!request) throw gone()
        if (!isSameHash(request.codeHash, hashCode(ticket, code))) {
            throw new FieldError('code', 'Wrong code')
        }
        return request
    }

    /** Uses up a checked request. Only one caller can. */
    use = async (
        request: StudentEmailCode,
        manager: EntityManager,
    ): Promise<void> => {
        const { affected } = await manager.delete(StudentEmailCode, {
            id: request.id,
            expiresAt: MoreThan(new Date()),
        })
        if (!affected) throw gone()
    }

    /**
     * Ends the other resets of an email. They stay in the table, where they
     * count for the mails of the day.
     */
    expireResets = async (
        email: string,
        manager: EntityManager,
    ): Promise<void> => {
        const now = new Date()
        await manager.update(
            StudentEmailCode,
            { email, purpose: 'reset', expiresAt: MoreThan(now) },
            { expiresAt: now },
        )
    }

    /** Makes everything about one email in transactions wait for its turn. */
    lockEmail = async (
        email: string,
        manager: EntityManager,
    ): Promise<void> => {
        await manager.query(
            'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
            [email],
        )
    }

    /** Forgets a request whose mail could not be sent. */
    cancel = async (ticket: string): Promise<void> => {
        await this.codes.delete({ ticketHash: sha256(ticket) })
    }

    /** One request per email at a time, so parallel ones cannot pass the limit. */
    private assertMailAllowed = async (
        manager: EntityManager,
        email: string,
    ): Promise<void> => {
        await this.lockEmail(email, manager)
        const sent = await manager.sum(StudentEmailCode, 'sends', {
            email,
            createdAt: MoreThan(new Date(Date.now() - DAY_MS)),
        })
        if (Number(sent ?? 0) >= MAX_SENDS_PER_DAY) throw tooManyMails()
    }
}
