import express from 'express'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { BudgetService } from './budget.service'
import { BudgetController } from './budget.controller'
import {
    budgetMonthParamValidator,
    getBudgetValidator,
    replaceBudgetValidator,
} from './budget.validators'

const budgetController = new BudgetController(
    new BudgetService(AppDataSource),
    logger,
)

/** Mounted at /api/v1/admin/budgets. */
export const budgetRouter = express.Router()
budgetRouter.get(
    '/',
    getBudgetValidator,
    validateRequest,
    budgetController.getMonth,
)
budgetRouter.put(
    '/:month',
    budgetMonthParamValidator,
    replaceBudgetValidator,
    validateRequest,
    budgetController.replaceMonth,
)
budgetRouter.post(
    '/:month/copy-previous',
    budgetMonthParamValidator,
    validateRequest,
    budgetController.copyPrevious,
)
