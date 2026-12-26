import 'reflect-metadata'
import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import { Config } from './config'
import authRouter from './modules/auth/auth.routes'
import studentAuthRouter from './modules/students/oauth/oauth.routes'
import studentPasswordRouter from './modules/students/password/student-password.routes'
import studentRouter from './modules/students/student.routes'
import publicRouter from './routes/public'
import adminRouter from './routes/admin'
import authenticate from './common/middlewares/authenticate'
import {
    globalErrorHandler,
    notFoundHandler,
} from './common/middlewares/globalErrorHandler'

const app = express()

app.disable('x-powered-by')
// Needed so rate limiting sees the real client IP behind a proxy.
app.set('trust proxy', 1)

app.use(cors({ origin: Config.CORS_ORIGINS, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

app.get('/health', (req, res) => {
    res.json({ status: 'ok' })
})

app.use('/api/v1/auth', authRouter)
app.use('/api/v1/admin', authenticate, adminRouter)
// First, because the Google router limits everything that reaches it.
app.use('/api/v1/student-auth', studentPasswordRouter)
app.use('/api/v1/student-auth', studentAuthRouter)
app.use('/api/v1/student', studentRouter)
app.use('/api/v1', publicRouter)

app.use(notFoundHandler)
app.use(globalErrorHandler)

export default app
