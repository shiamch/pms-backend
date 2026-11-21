import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import {
    CreateRecurringInput,
    PayRecurringInput,
    RecurringService,
    SkipRecurringInput,
    UpdateRecurringInput,
} from './recurring.service'

const notFound = () => createHttpError(404, 'Recurring expense not found')

export class RecurringController {
    constructor(
        private readonly recurringService: RecurringService,
        private readonly logger: Logger,
    ) {}

    /** GET / - every recurring expense with its `lastAmount`. */
    list = async (req: Request, res: Response) => {
        const { isActive } = matchedData<{ isActive?: boolean }>(req)
        res.json(await this.recurringService.list(isActive))
    }

    /** GET /:id - one recurring expense with its recent monthly history. */
    getById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const recurring = await this.recurringService.findById(id)
        if (!recurring) throw notFound()
        res.json(recurring)
    }

    /** POST / - creates a recurring expense. */
    create = async (req: Request, res: Response) => {
        const recurring = await this.recurringService.create(
            matchedData<CreateRecurringInput>(req),
        )
        this.logger.info('Recurring expense created', { id: recurring.id })
        res.status(201).json(recurring)
    }

    /** PATCH /:id - updates a recurring expense (e.g. pause it with `isActive: false`). */
    update = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            UpdateRecurringInput & { id: number }
        >(req)
        const recurring = await this.recurringService.update(id, input)
        if (!recurring) throw notFound()
        this.logger.info('Recurring expense updated', { id })
        res.json(recurring)
    }

    /** DELETE /:id - deletes a recurring expense; paid expenses are kept. */
    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.recurringService.delete(id)
        if (!deleted) throw notFound()
        this.logger.info('Recurring expense deleted', { id })
        res.status(204).send()
    }

    /** POST /:id/pay - records the real amount paid for a month. */
    pay = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            PayRecurringInput & { id: number }
        >(req)
        const paid = await this.recurringService.pay(id, input)
        if (!paid) throw notFound()
        this.logger.info('Recurring expense paid', {
            id,
            month: paid.occurrence.month,
        })
        res.status(201).json(paid)
    }

    /** POST /:id/skip - marks a month as not needed. */
    skip = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            SkipRecurringInput & { id: number }
        >(req)
        const occurrence = await this.recurringService.skip(id, input)
        if (!occurrence) throw notFound()
        this.logger.info('Recurring expense skipped', {
            id,
            month: occurrence.month,
        })
        res.status(201).json(occurrence)
    }

    /** DELETE /:id/occurrences/:month - undoes a skip so the month is due again. */
    undoSkip = async (req: Request, res: Response) => {
        const { id, month } = matchedData<{ id: number; month: string }>(req)
        const undone = await this.recurringService.undoSkip(id, month)
        if (!undone) {
            throw createHttpError(404, 'Nothing recorded for this month')
        }
        this.logger.info('Recurring skip undone', { id, month })
        res.status(204).send()
    }
}
