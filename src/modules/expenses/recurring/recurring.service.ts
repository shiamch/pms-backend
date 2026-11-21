import createHttpError from 'http-errors'
import { DataSource } from 'typeorm'
import { translateDbErrors } from '../../../common/dbErrors'
import { Expense } from '../expenses/expense.entity'
import { ExpenseItem } from '../expenses/expense-item.entity'
import { ExpenseService } from '../expenses/expense.service'
import { currentMonth, todayInAppTz } from '../shared/month'
import { RecurringExpense } from './recurring-expense.entity'
import {
    OccurrenceStatus,
    RecurringOccurrence,
} from './recurring-occurrence.entity'

export interface CreateRecurringInput {
    productId: number
    dueDay: number
    isActive?: boolean
    note?: string | null
}

export type UpdateRecurringInput = Partial<CreateRecurringInput>

export interface PayRecurringInput {
    /** Month being paid for, `YYYY-MM`. Defaults to the current month. */
    month?: string
    /** Day the money was paid. Defaults to today. */
    spentOn?: string
    lineTotal: number
    note?: string | null
}

export interface SkipRecurringInput {
    month?: string
    note?: string | null
}

/** How many past months of history `findById` returns. */
const HISTORY_MONTHS = 12

const productNotFound = () => createHttpError(400, 'Product not found')
const alreadyAnswered = () =>
    createHttpError(409, 'This month is already marked as paid or skipped')

export class RecurringService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly expenseService: ExpenseService,
    ) {}

    private get recurringRepository() {
        return this.dataSource.getRepository(RecurringExpense)
    }

    private get occurrenceRepository() {
        return this.dataSource.getRepository(RecurringOccurrence)
    }

    /**
     * Returns the amount of the latest paid month for each recurring expense
     * id, keyed by id. Ids that were never paid are missing from the map.
     */
    lastAmounts = async (ids: number[]): Promise<Map<number, number>> => {
        if (ids.length === 0) return new Map()

        // DISTINCT ON keeps only the first row per recurring expense, which
        // the ORDER BY makes the most recent paid month.
        const rows: { recurringExpenseId: number; lineTotal: number }[] =
            await this.dataSource.query(
                `SELECT DISTINCT ON (o."recurringExpenseId")
                        o."recurringExpenseId" AS "recurringExpenseId",
                        i."lineTotal" AS "lineTotal"
                   FROM recurring_occurrences o
                   JOIN expense_items i ON i.id = o."expenseItemId"
                  WHERE o.status = 'paid' AND o."recurringExpenseId" = ANY($1)
                  ORDER BY o."recurringExpenseId", o.month DESC, o.id DESC`,
                [ids],
            )
        return new Map(
            rows.map((row) => [row.recurringExpenseId, row.lineTotal]),
        )
    }

    /** Lists recurring expenses by due day, each with its product and `lastAmount`. */
    list = async (isActive?: boolean) => {
        const recurring = await this.recurringRepository.find({
            where: isActive === undefined ? {} : { isActive },
            relations: { product: true },
            order: { dueDay: 'ASC', id: 'ASC' },
        })
        const amounts = await this.lastAmounts(recurring.map((r) => r.id))
        return recurring.map((r) => ({
            ...r,
            lastAmount: amounts.get(r.id) ?? null,
        }))
    }

    /** One recurring expense with `lastAmount` and the latest months' history, or null. */
    findById = async (id: number) => {
        const recurring = await this.recurringRepository.findOne({
            where: { id },
            relations: { product: true },
        })
        if (!recurring) return null

        const [amounts, occurrences] = await Promise.all([
            this.lastAmounts([id]),
            this.occurrenceRepository.find({
                where: { recurringExpenseId: id },
                order: { month: 'DESC' },
                take: HISTORY_MONTHS,
            }),
        ])
        return {
            ...recurring,
            lastAmount: amounts.get(id) ?? null,
            occurrences,
        }
    }

    /** Creates a recurring expense. Throws 400 for an unknown product. */
    create = (input: CreateRecurringInput) =>
        translateDbErrors(
            this.recurringRepository.save(
                this.recurringRepository.create(input),
            ),
            { foreignKey: productNotFound() },
        )

    /** Updates a recurring expense. Returns null if it does not exist. */
    update = async (id: number, input: UpdateRecurringInput) => {
        const recurring = await this.recurringRepository.findOneBy({ id })
        if (!recurring) return null

        Object.assign(recurring, input)
        return translateDbErrors(this.recurringRepository.save(recurring), {
            foreignKey: productNotFound(),
        })
    }

    /**
     * Deletes a recurring expense and its monthly history.
     * Expenses already paid through it are kept.
     */
    delete = async (id: number) => {
        const result = await this.recurringRepository.delete({ id })
        return (result.affected ?? 0) > 0
    }

    /**
     * Marks a month as paid: creates an expense with one line for the real
     * amount and links it to the month, all in one transaction.
     * Returns null if the recurring expense does not exist, throws 409 if
     * the month is already paid or skipped.
     */
    pay = async (id: number, input: PayRecurringInput) => {
        const paid = await translateDbErrors(
            this.dataSource.transaction(async (manager) => {
                const recurring = await manager.findOneBy(RecurringExpense, {
                    id,
                })
                if (!recurring) return null

                const expense = await manager.save(Expense, {
                    spentOn: input.spentOn ?? todayInAppTz(),
                    note: input.note ?? null,
                })
                const item = await manager.save(ExpenseItem, {
                    expenseId: expense.id,
                    productId: recurring.productId,
                    lineTotal: input.lineTotal,
                })
                // The UNIQUE (recurringExpenseId, month) constraint rejects a
                // second answer for the same month and rolls everything back.
                const occurrence = await manager.save(RecurringOccurrence, {
                    recurringExpenseId: id,
                    month: input.month ?? currentMonth(),
                    status: OccurrenceStatus.PAID,
                    expenseItemId: item.id,
                    note: null,
                })
                return { occurrence, expenseId: expense.id }
            }),
            { unique: alreadyAnswered() },
        )
        if (!paid) return null

        return {
            occurrence: paid.occurrence,
            expense: await this.expenseService.findById(paid.expenseId),
        }
    }

    /**
     * Marks a month as not needed (no expense is created).
     * Returns null if the recurring expense does not exist, throws 409 if
     * the month is already paid or skipped.
     */
    skip = async (id: number, input: SkipRecurringInput) => {
        const exists = await this.recurringRepository.existsBy({ id })
        if (!exists) return null

        return translateDbErrors(
            this.occurrenceRepository.save(
                this.occurrenceRepository.create({
                    recurringExpenseId: id,
                    month: input.month ?? currentMonth(),
                    status: OccurrenceStatus.SKIPPED,
                    expenseItemId: null,
                    note: input.note ?? null,
                }),
            ),
            { unique: alreadyAnswered() },
        )
    }

    /**
     * Undoes a skip so the month is due again. Returns false if there is no
     * answer for that month. A paid month throws 409: delete its expense instead.
     */
    undoSkip = async (id: number, month: string) => {
        const occurrence = await this.occurrenceRepository.findOneBy({
            recurringExpenseId: id,
            month,
        })
        if (!occurrence) return false

        if (occurrence.status === OccurrenceStatus.PAID) {
            throw createHttpError(
                409,
                'This month is paid. Delete its expense to undo the payment.',
            )
        }
        await this.occurrenceRepository.delete({ id: occurrence.id })
        return true
    }
}
