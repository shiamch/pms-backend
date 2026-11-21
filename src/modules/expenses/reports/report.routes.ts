import express from 'express'
import { checkSchema } from 'express-validator'
import { AppDataSource } from '../../../config/data-source'
import { validateRequest } from '../../../common/middlewares/validateRequest'
import { ExpenseService } from '../expenses/expense.service'
import { RecurringService } from '../recurring/recurring.service'
import { monthField } from '../shared/fields'
import { ReportService } from './report.service'
import { ReportController } from './report.controller'

const expenseService = new ExpenseService(AppDataSource)
const reportController = new ReportController(
    new ReportService(
        AppDataSource,
        expenseService,
        new RecurringService(AppDataSource, expenseService),
    ),
)

/** `?month=YYYY-MM`, optional: the controller falls back to the current month. */
const monthQueryValidator = checkSchema({ month: monthField(true) }, ['query'])

/** Mounted at /api/v1/admin/expense-reports. Read only. */
export const reportRouter = express.Router()
reportRouter.get(
    '/dashboard',
    monthQueryValidator,
    validateRequest,
    reportController.dashboard,
)
reportRouter.get(
    '/weekly',
    monthQueryValidator,
    validateRequest,
    reportController.weekly,
)
