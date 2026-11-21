import express from 'express'
import { AppDataSource } from '../../../config/data-source'
import logger from '../../../config/logger'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { idParamValidator } from '../../../common/validators'
import { ExpenseService } from '../expenses/expense.service'
import { RecurringService } from './recurring.service'
import { RecurringController } from './recurring.controller'
import {
    createRecurringValidator,
    listRecurringValidator,
    monthParamValidator,
    payRecurringValidator,
    skipRecurringValidator,
    updateRecurringValidator,
} from './recurring.validators'

const recurringController = new RecurringController(
    new RecurringService(AppDataSource, new ExpenseService(AppDataSource)),
    logger,
)

/** Mounted at /api/v1/admin/recurring-expenses. */
export const recurringRouter = express.Router()
recurringRouter.get(
    '/',
    listRecurringValidator,
    validateRequest,
    recurringController.list,
)
recurringRouter.get(
    '/:id',
    idParamValidator,
    validateRequest,
    recurringController.getById,
)
recurringRouter.post(
    '/',
    createRecurringValidator,
    validateRequest,
    recurringController.create,
)
recurringRouter.patch(
    '/:id',
    idParamValidator,
    updateRecurringValidator,
    validateRequest,
    recurringController.update,
)
recurringRouter.delete(
    '/:id',
    idParamValidator,
    validateRequest,
    recurringController.remove,
)
recurringRouter.post(
    '/:id/pay',
    idParamValidator,
    payRecurringValidator,
    validateRequest,
    recurringController.pay,
)
recurringRouter.post(
    '/:id/skip',
    idParamValidator,
    skipRecurringValidator,
    validateRequest,
    recurringController.skip,
)
recurringRouter.delete(
    '/:id/occurrences/:month',
    idParamValidator,
    monthParamValidator,
    validateRequest,
    recurringController.undoSkip,
)
