import express from 'express'
import { AppDataSource } from '../../config/data-source'
import logger from '../../config/logger'
import { validateRequest } from '../../common/middlewares/validateRequest'
import { idParamValidator } from '../../common/validators'
import { Blog } from './blog.entity'
import { BlogService } from './blog.service'
import { BlogController } from './blog.controller'
import {
    createBlogValidator,
    listBlogsValidator,
    updateBlogValidator,
} from './blog.validators'

const blogController = new BlogController(
    new BlogService(AppDataSource.getRepository(Blog)),
    logger,
)

/** Mounted at /api/v1/blogs. No auth, published posts only. */
export const publicBlogRouter = express.Router()
publicBlogRouter.get(
    '/',
    listBlogsValidator,
    validateRequest,
    blogController.publicList,
)
publicBlogRouter.get('/:slug', blogController.publicGetBySlug)

/** Mounted at /api/v1/admin/blogs. `authenticate` runs at the admin group level. */
export const adminBlogRouter = express.Router()
adminBlogRouter.get(
    '/',
    listBlogsValidator,
    validateRequest,
    blogController.adminList,
)
adminBlogRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    blogController.adminGetById,
)
adminBlogRouter.post(
    '/',
    createBlogValidator,
    validateRequest,
    blogController.create,
)
adminBlogRouter.patch(
    '/:id',
    idParamValidator,
    updateBlogValidator,
    validateRequest,
    blogController.update,
)
adminBlogRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    blogController.remove,
)
