import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import {
    CreateExpenseInput,
    ExpenseService,
    ListExpensesQuery,
    UpdateExpenseInput,
} from './expense.service'

export class ExpenseController {
    constructor(
        private readonly expenseService: ExpenseService,
        private readonly logger: Logger,
    ) {}

    /** GET / - paginated expenses, newest first, optionally for one month. */
    list = async (req: Request, res: Response) => {
        res.json(
            await this.expenseService.list(matchedData<ListExpensesQuery>(req)),
        )
    }

    /** GET /:id - one expense with its items and total. */
    getById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const expense = await this.expenseService.findById(id)
        if (!expense) {
            throw createHttpError(404, 'Expense not found')
        }
        res.json(expense)
    }

    /** POST / - creates an expense with its items. */
    create = async (req: Request, res: Response) => {
        const expense = await this.expenseService.create(
            matchedData<CreateExpenseInput>(req),
        )
        this.logger.info('Expense created', { id: expense?.id })
        res.status(201).json(expense)
    }

    /** PATCH /:id - updates the date, note and/or the full item list. */
    update = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            UpdateExpenseInput & { id: number }
        >(req)
        const expense = await this.expenseService.update(id, input)
        if (!expense) {
            throw createHttpError(404, 'Expense not found')
        }
        this.logger.info('Expense updated', { id })
        res.json(expense)
    }

    /** DELETE /:id - deletes an expense and its items. */
    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.expenseService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Expense not found')
        }
        this.logger.info('Expense deleted', { id })
        res.status(204).send()
    }
}
