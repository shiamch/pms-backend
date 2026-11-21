import express from 'express'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { idParamValidator } from '../../../common/validators'
import { ExpenseCategory } from './expense-category.entity'
import { Product } from './product.entity'
import { CategoryService } from './category.service'
import { ProductService } from './product.service'
import { CategoryController } from './category.controller'
import { ProductController } from './product.controller'
import {
    createCategoryValidator,
    createProductValidator,
    listCategoriesValidator,
    listProductsValidator,
    updateCategoryValidator,
    updateProductValidator,
} from './catalog.validators'

const categoryController = new CategoryController(
    new CategoryService(AppDataSource.getRepository(ExpenseCategory)),
    logger,
)
const productController = new ProductController(
    new ProductService(AppDataSource.getRepository(Product)),
    logger,
)

/** Mounted at /api/v1/admin/expense-categories. */
export const expenseCategoryRouter = express.Router()
expenseCategoryRouter.get(
    '/',
    listCategoriesValidator,
    validateRequest,
    categoryController.list,
)
expenseCategoryRouter.post(
    '/',
    createCategoryValidator,
    validateRequest,
    categoryController.create,
)
expenseCategoryRouter.patch(
    '/:id',
    idParamValidator,
    updateCategoryValidator,
    validateRequest,
    categoryController.update,
)
expenseCategoryRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    categoryController.remove,
)

/** Mounted at /api/v1/admin/products. */
export const productRouter = express.Router()
productRouter.get(
    '/',
    listProductsValidator,
    validateRequest,
    productController.list,
)
productRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    productController.getById,
)
productRouter.post(
    '/',
    createProductValidator,
    validateRequest,
    productController.create,
)
productRouter.patch(
    '/:id',
    idParamValidator,
    updateProductValidator,
    validateRequest,
    productController.update,
)
productRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    productController.remove,
)
