import express from 'express'
import { adminBlogRouter } from '../modules/blogs/blog.routes'

/**
 * Every admin feature is mounted here. The whole group is protected by
 * `authenticate` in app.ts, so routes here do not add it again.
 */
const adminRouter = express.Router()

adminRouter.use('/blogs', adminBlogRouter)

export default adminRouter
