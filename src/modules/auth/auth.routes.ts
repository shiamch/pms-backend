import express from 'express'
import { AppDataSource } from '../../config/data-source'
import logger from '../../config/logger'
import { User } from '../users/user.entity'
import { UserService } from '../users/user.service'
import { RefreshToken } from './refresh-token.entity'
import { TokenService } from './token.service'
import { CredentialService } from './credential.service'
import { AuthController } from './auth.controller'
import { loginValidator } from './auth.validators'
import { validateRequest } from '../../common/middlewares/validateRequest'
import { loginRateLimiter } from '../../common/middlewares/rateLimiters'
import authenticate from '../../common/middlewares/authenticate'
import parseRefreshToken from '../../common/middlewares/parseRefreshToken'
import validateRefreshToken from '../../common/middlewares/validateRefreshToken'

const router = express.Router()

const authController = new AuthController(
    new UserService(AppDataSource.getRepository(User)),
    new TokenService(AppDataSource.getRepository(RefreshToken)),
    new CredentialService(),
    logger,
)

// No /register: the only account is the owner, created by `pnpm seed:admin`.
router.post(
    '/login',
    loginRateLimiter,
    loginValidator,
    validateRequest,
    authController.login,
)
router.get('/self', authenticate, authController.self)
router.post('/refresh', validateRefreshToken, authController.refresh)
router.post('/logout', authenticate, parseRefreshToken, authController.logout)

export default router
