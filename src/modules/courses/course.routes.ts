import express from 'express'
import { validateRequest } from '../../common/middlewares/validateRequest'
import { idParamValidator } from '../../common/validators'
import { AppDataSource } from '../../config/data-source'
import logger from '../../config/logger'
import { CourseController } from './course.controller'
import { CourseService } from './course.service'
import {
    createCourseValidator,
    listCoursesValidator,
    updateCourseValidator,
} from './course.validators'

const courseController = new CourseController(
    new CourseService(AppDataSource),
    logger,
)

/** Mounted at /api/v1/courses. No auth, published content only. */
export const publicCourseRouter = express.Router()
publicCourseRouter.get(
    '/',
    listCoursesValidator,
    validateRequest,
    courseController.publicList,
)
publicCourseRouter.get('/:slug', courseController.publicGetBySlug)

/** Mounted at /api/v1/admin/courses. `authenticate` runs at the admin group level. */
export const adminCourseRouter = express.Router()
adminCourseRouter.get(
    '/',
    listCoursesValidator,
    validateRequest,
    courseController.adminList,
)
adminCourseRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    courseController.adminGetById,
)
adminCourseRouter.post(
    '/',
    createCourseValidator,
    validateRequest,
    courseController.create,
)
adminCourseRouter.patch(
    '/:id',
    idParamValidator,
    updateCourseValidator,
    validateRequest,
    courseController.update,
)
adminCourseRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    courseController.remove,
)
