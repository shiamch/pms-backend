import express from 'express'
import { publicBlogRouter } from '../modules/blogs/blog.routes'
import { publicCourseRouter } from '../modules/courses/course.routes'

/** Read only routes for visitors. No authentication. */
const publicRouter = express.Router()

publicRouter.use('/blogs', publicBlogRouter)
publicRouter.use('/courses', publicCourseRouter)

export default publicRouter
