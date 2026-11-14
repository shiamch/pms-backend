import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import { UserService } from '../users/user.service'
import { User } from '../users/user.entity'
import { TokenService } from './token.service'
import { CredentialService } from './credential.service'
import { clearAuthCookies, setAuthCookies } from './cookies'
import { AccessTokenPayload, AuthRequest } from '../../common/types'

const INVALID_CREDENTIALS = 'Email or password does not match.'

export class AuthController {
    constructor(
        private readonly userService: UserService,
        private readonly tokenService: TokenService,
        private readonly credentialService: CredentialService,
        private readonly logger: Logger,
    ) {}

    /** Creates a new token pair for the user and sets them as cookies. */
    private issueTokens = async (
        res: Response,
        user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>,
    ) => {
        const payload: AccessTokenPayload = {
            sub: String(user.id),
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
        }
        const accessToken = this.tokenService.generateAccessToken(payload)
        const storedToken = await this.tokenService.persistRefreshToken(user.id)
        const refreshToken = this.tokenService.generateRefreshToken({
            ...payload,
            id: String(storedToken.id),
        })
        setAuthCookies(res, accessToken, refreshToken)
    }

    login = async (req: Request, res: Response) => {
        const { email, password } = matchedData<{
            email: string
            password: string
        }>(req)

        const user = await this.userService.findByEmailWithPassword(email)
        if (!user) {
            throw createHttpError(400, INVALID_CREDENTIALS)
        }

        const passwordMatch = await this.credentialService.comparePassword(
            password,
            user.password,
        )
        if (!passwordMatch) {
            throw createHttpError(400, INVALID_CREDENTIALS)
        }

        await this.issueTokens(res, user)
        this.logger.info('User has been logged in', { id: user.id })
        res.json({ id: user.id })
    }

    self = async (req: Request, res: Response) => {
        const { auth } = req as AuthRequest
        const user = await this.userService.findById(Number(auth.sub))
        if (!user) {
            throw createHttpError(401, 'User not found')
        }
        res.json(user)
    }

    /** Rotates the refresh token: the old one is deleted, a new pair is issued. */
    refresh = async (req: Request, res: Response) => {
        const { auth } = req as AuthRequest
        const user = await this.userService.findById(Number(auth.sub))
        if (!user) {
            throw createHttpError(401, 'User with the token could not be found')
        }

        await this.tokenService.deleteRefreshToken(Number(auth.id))
        await this.issueTokens(res, user)
        this.logger.info('Tokens refreshed', { id: user.id })
        res.json({ id: user.id })
    }

    logout = async (req: Request, res: Response) => {
        const { auth } = req as AuthRequest
        await this.tokenService.deleteRefreshToken(Number(auth.id))
        clearAuthCookies(res)
        this.logger.info('User has been logged out', { id: auth.sub })
        res.json({ message: 'Logged out successfully' })
    }
}
