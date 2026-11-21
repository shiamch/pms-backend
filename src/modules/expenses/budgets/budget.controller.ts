import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import { Logger } from 'winston'
import { currentMonth } from '../shared/month'
import { BudgetItemInput, BudgetService } from './budget.service'

export class BudgetController {
    constructor(
        private readonly budgetService: BudgetService,
        private readonly logger: Logger,
    ) {}

    /** GET /?month= - the budget of a month (the current one by default). */
    getMonth = async (req: Request, res: Response) => {
        const { month } = matchedData<{ month?: string }>(req)
        res.json(await this.budgetService.getMonth(month ?? currentMonth()))
    }

    /** PUT /:month - replaces the whole budget of a month. */
    replaceMonth = async (req: Request, res: Response) => {
        const { month, items } = matchedData<{
            month: string
            items: BudgetItemInput[]
        }>(req)
        const budget = await this.budgetService.replaceMonth(month, items)
        this.logger.info('Budget replaced', { month, total: budget.total })
        res.json(budget)
    }

    /** POST /:month/copy-previous - starts a month with last month's budget. */
    copyPrevious = async (req: Request, res: Response) => {
        const { month } = matchedData<{ month: string }>(req)
        const budget = await this.budgetService.copyPrevious(month)
        this.logger.info('Budget copied from previous month', { month })
        res.status(201).json(budget)
    }
}
