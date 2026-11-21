import express from 'express'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { idParamValidator } from '../../../common/validators'
import { ExpenseService } from './expense.service'
import { ExpenseController } from './expense.controller'
import {
    createExpenseValidator,
    listExpensesValidator,
    updateExpenseValidator,
} from './expense.validators'

const expenseController = new ExpenseController(
    new ExpenseService(AppDataSource),
    logger,
)

/** Mounted at /api/v1/admin/expenses. */
export const expenseRouter = express.Router()
expenseRouter.get(
    '/',
    listExpensesValidator,
    validateRequest,
    expenseController.list,
)
expenseRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    expenseController.getById,
)
expenseRouter.post(
    '/',
    createExpenseValidator,
    validateRequest,
    expenseController.create,
)
expenseRouter.patch(
    '/:id',
    idParamValidator,
    updateExpenseValidator,
    validateRequest,
    expenseController.update,
)
expenseRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    expenseController.remove,
)
