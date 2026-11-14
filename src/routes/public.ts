import express from 'express'
import { publicBlogRouter } from '../modules/blogs/blog.routes'

/** Read only routes for visitors. No authentication. */
const publicRouter = express.Router()

publicRouter.use('/blogs', publicBlogRouter)

export default publicRouter
