import { timingSafeEqual } from 'node:crypto'
import { Request, Response } from 'express'
import { Logger } from 'winston'
import { Config } from '../../../config'
import { SessionService } from '../session.service'
import {
    clearSignInCookie,
    getSignIn,
    PendingSignIn,
    setSignInCookie,
    setStudentCookie,
} from '../student-cookies'
import { StudentService } from '../student.service'
import { OAuthError, OAuthProvider } from './oauth-provider'
import { codeChallengeOf, randomToken } from './pkce'
import { safeStudentReturnTo } from './return-to'

const redirectToLogin = (
    res: Response,
    error: 'google' | 'unavailable',
    returnTo: string,
) => {
    const query = new URLSearchParams({ error, returnTo })
    res.redirect(`${Config.FRONTEND_URL}/login?${query.toString()}`)
}

const isSameState = (received: unknown, expected: string) => {
    if (typeof received !== 'string') return false
    const [a, b] = [Buffer.from(received), Buffer.from(expected)]
    return a.length === b.length && timingSafeEqual(a, b)
}

/** The code Google sent, if this browser is the one that started. */
const receivedCode = (req: Request, pending: PendingSignIn) => {
    if (!isSameState(req.query.state, pending.state)) {
        throw new OAuthError('State does not match')
    }
    const { code } = req.query
    if (typeof code !== 'string' || !code) {
        throw new OAuthError('Cancelled, or no code received')
    }
    return code
}

/** Unexpected errors can quote emails, so only their code and stack is kept. */
const describeError = (err: unknown) => {
    if (!(err instanceof Error)) return {}
    return {
        type: err.name,
        code: (err as { code?: unknown }).code,
        stack: err.stack?.split('\n').filter((line) => /^\s+at /.test(line)),
    }
}

/** Sends people to a sign-in provider and signs them in when they return. */
export class OAuthController {
    constructor(
        private readonly provider: OAuthProvider,
        private readonly studentService: StudentService,
        private readonly sessionService: SessionService,
        private readonly logger: Logger,
    ) {}

    start = (req: Request, res: Response) => {
        const returnTo = safeStudentReturnTo(req.query.returnTo)
        if (!this.provider.isConfigured()) {
            return redirectToLogin(res, 'unavailable', returnTo)
        }
        const state = randomToken()
        const codeVerifier = randomToken()
        setSignInCookie(res, { state, codeVerifier, returnTo })
        res.redirect(
            this.provider.authorizationUrl({
                state,
                codeChallenge: codeChallengeOf(codeVerifier),
            }),
        )
    }

    callback = async (req: Request, res: Response) => {
        const pending = getSignIn(req)
        const returnTo = safeStudentReturnTo(pending?.returnTo)
        clearSignInCookie(res)
        try {
            setStudentCookie(res, await this.createSession(req, pending))
        } catch (err) {
            this.logFailure(err)
            return redirectToLogin(res, this.provider.name, returnTo)
        }
        res.redirect(Config.FRONTEND_URL + returnTo)
    }

    private createSession = async (
        req: Request,
        pending: PendingSignIn | undefined,
    ): Promise<string> => {
        if (!pending) throw new OAuthError('No sign-in cookie')

        const profile = await this.provider.fetchProfile({
            code: receivedCode(req, pending),
            codeVerifier: pending.codeVerifier,
        })
        const student = await this.studentService.signIn(
            this.provider.name,
            profile,
        )
        return this.sessionService.create(student.id)
    }

    private logFailure = (err: unknown) => {
        const provider = this.provider.name
        if (err instanceof OAuthError) {
            this.logger.warn('Student sign-in refused', {
                provider,
                reason: err.message,
            })
            return
        }
        this.logger.error('Student sign-in failed', {
            provider,
            ...describeError(err),
        })
    }
}
