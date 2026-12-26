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
import { LessonBulkController } from './lesson-bulk.controller'
import { LessonBulkService } from './lesson-bulk.service'
import { bulkValidator } from './lesson-bulk.validators'
import { LessonController } from './lesson.controller'
import { LessonService } from './lesson.service'
import {
    createLessonValidator,
    updateLessonValidator,
} from './lesson.validators'
import { OutlineController } from './outline.controller'
import { OutlineService } from './outline.service'
import { saveOutlineValidator, sectionValidator } from './outline.validators'
import { TrashController } from './trash.controller'
import { TrashService } from './trash.service'
import { listTrashValidator, trashTypeValidator } from './trash.validators'

const courseController = new CourseController(
    new CourseService(AppDataSource),
    logger,
)
const outlineController = new OutlineController(
    new OutlineService(AppDataSource),
    logger,
)
const lessonController = new LessonController(
    new LessonService(AppDataSource),
    logger,
)
const lessonBulkController = new LessonBulkController(
    new LessonBulkService(AppDataSource),
    logger,
)
const trashController = new TrashController(
    new TrashService(AppDataSource),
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
publicCourseRouter.get('/:slug/lessons/:lessonSlug', lessonController.publicGet)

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
    trashController.moveToTrash('course'),
)
adminCourseRouter.put(
    '/:id/outline',
    idParamValidator,
    saveOutlineValidator,
    validateRequest,
    outlineController.save,
)
adminCourseRouter.post(
    '/:id/sections',
    idParamValidator,
    sectionValidator,
    validateRequest,
    outlineController.addSection,
)
adminCourseRouter.post(
    '/:id/lessons/bulk',
    idParamValidator,
    bulkValidator,
    validateRequest,
    lessonBulkController.apply,
)

/** Mounted at /api/v1/admin/course-sections. */
export const adminSectionRouter = express.Router()
adminSectionRouter.patch(
    '/:id',
    idParamValidator,
    sectionValidator,
    validateRequest,
    outlineController.renameSection,
)
adminSectionRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    trashController.moveToTrash('section'),
)
adminSectionRouter.post(
    '/:id/lessons',
    idParamValidator,
    createLessonValidator,
    validateRequest,
    lessonController.create,
)

/** Mounted at /api/v1/admin/lessons. */
export const adminLessonRouter = express.Router()
adminLessonRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    lessonController.adminGetById,
)
adminLessonRouter.patch(
    '/:id',
    idParamValidator,
    updateLessonValidator,
    validateRequest,
    lessonController.update,
)
adminLessonRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    trashController.moveToTrash('lesson'),
)

/** Mounted at /api/v1/admin/trash. */
export const adminTrashRouter = express.Router()
adminTrashRouter.get(
    '/',
    listTrashValidator,
    validateRequest,
    trashController.list,
)
adminTrashRouter.post(
    '/:type/:id/restore',
    trashTypeValidator,
    idParamValidator,
    validateRequest,
    trashController.restore,
)
adminTrashRouter.delete(
    '/:type/:id',
    trashTypeValidator,
    idParamValidator,
    validateRequest,
    trashController.deleteForever,
)
