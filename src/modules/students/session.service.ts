import { createHash, randomBytes } from 'node:crypto'
import { DataSource, EntityManager, LessThanOrEqual } from 'typeorm'
import { StudentSession } from './student-session.entity'
import { Student } from './student.entity'

/** How long a student session lives after it is created or extended. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** Tokens are long and random, so a plain fast hash is enough. */
const hashToken = (token: string) =>
    createHash('sha256').update(token).digest('hex')

const newExpiry = () => new Date(Date.now() + SESSION_TTL_MS)

/**
 * Student sessions: random tokens, unrelated to the owner's JWTs, so they
 * can never open an admin route.
 */
export class SessionService {
    constructor(private readonly dataSource: DataSource) {}

    private get sessions() {
        return this.dataSource.getRepository(StudentSession)
    }

    /**
     * Starts a session, as part of `manager`'s transaction, and returns its
     * token. Drops the expired ones.
     */
    create = async (
        studentId: number,
        manager: EntityManager = this.dataSource.manager,
    ): Promise<string> => {
        await manager.delete(StudentSession, {
            studentId,
            expiresAt: LessThanOrEqual(new Date()),
        })
        const token = randomBytes(32).toString('base64url')
        await manager.insert(StudentSession, {
            studentId,
            tokenHash: hashToken(token),
            expiresAt: newExpiry(),
        })
        return token
    }

    /**
     * The student of a live session, or null. A session past half its life is
     * extended, and `extended` tells the caller to send the cookie again.
     */
    findStudent = async (
        token: string,
    ): Promise<{ student: Student; extended: boolean } | null> => {
        const session = await this.sessions.findOne({
            where: { tokenHash: hashToken(token) },
            relations: { student: true },
        })
        if (!session?.student) return null

        const msLeft = session.expiresAt.getTime() - Date.now()
        if (msLeft <= 0) return null

        const extended = msLeft < SESSION_TTL_MS / 2
        if (extended) {
            await this.sessions.update(session.id, { expiresAt: newExpiry() })
        }
        return { student: session.student, extended }
    }

    /** Ends every session of a student, as part of `manager`'s transaction. */
    deleteAll = async (
        studentId: number,
        manager: EntityManager = this.dataSource.manager,
    ): Promise<void> => {
        await manager.delete(StudentSession, { studentId })
    }

    /** Ends the session of a token, if there is one. */
    delete = async (token: string): Promise<void> => {
        await this.sessions.delete({ tokenHash: hashToken(token) })
    }
}
