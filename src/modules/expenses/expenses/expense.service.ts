import createHttpError from 'http-errors'
import { DataSource, EntityManager, In } from 'typeorm'
import { Paginated, PaginationQuery } from '../../../common/types'
import { Product } from '../catalog/product.entity'
import { monthRange, todayInAppTz } from '../shared/month'
import { type Unit } from '../shared/units'
import { Expense } from './expense.entity'
import { ExpenseItem } from './expense-item.entity'

export interface ExpenseItemInput {
    /** Only on update: the existing line to change. */
    id?: number
    productId: number
    quantity?: number
    unit?: Unit | null
    unitPrice?: number | null
    lineTotal: number
    note?: string | null
}

export interface CreateExpenseInput {
    spentOn?: string
    note?: string | null
    items: ExpenseItemInput[]
}

export interface UpdateExpenseInput {
    spentOn?: string
    note?: string | null
    items?: ExpenseItemInput[]
}

export interface ListExpensesQuery extends PaginationQuery {
    month?: string
}

/** A row of the expense list: the expense plus its item count and total. */
export interface ExpenseSummary {
    id: number
    spentOn: string
    note: string | null
    itemCount: number
    total: number
    createdAt: Date
}

/**
 * Item columns taken from the input. Every line is sent in full,
 * so an omitted optional field is cleared rather than kept.
 */
const itemValues = (input: ExpenseItemInput) => ({
    productId: input.productId,
    quantity: input.quantity ?? 1,
    unit: input.unit ?? null,
    unitPrice: input.unitPrice ?? null,
    lineTotal: input.lineTotal,
    note: input.note ?? null,
})

/** Throws 400 when any of the items points to a product that does not exist. */
const assertProductsExist = async (
    manager: EntityManager,
    items: ExpenseItemInput[],
) => {
    const ids = [...new Set(items.map((item) => item.productId))]
    const found = await manager.find(Product, {
        select: { id: true },
        where: { id: In(ids) },
    })
    const foundIds = new Set(found.map((product) => product.id))
    const missing = ids.filter((id) => !foundIds.has(id))
    if (missing.length > 0) {
        throw createHttpError(400, `Product not found: ${missing.join(', ')}`)
    }
}

export class ExpenseService {
    constructor(private readonly dataSource: DataSource) {}

    /** Loads one expense with its items (and their products) plus the total, or null. */
    private load = async (manager: EntityManager, id: number) => {
        const expense = await manager.findOne(Expense, {
            where: { id },
            relations: { items: { product: true } },
            order: { items: { id: 'ASC' } },
        })
        if (!expense) return null

        const total = (expense.items ?? []).reduce(
            (sum, item) => sum + item.lineTotal,
            0,
        )
        return { ...expense, total }
    }

    /** Finds one expense with its items and total, or null. */
    findById = (id: number) => this.load(this.dataSource.manager, id)

    /**
     * Lists expenses newest first, each with its item count and total.
     * `month` (`YYYY-MM`) limits the list to that month.
     */
    list = async ({
        currentPage,
        perPage,
        month,
    }: ListExpensesQuery): Promise<Paginated<ExpenseSummary>> => {
        const query = this.dataSource
            .getRepository(Expense)
            .createQueryBuilder('expense')

        if (month) {
            const { start, end } = monthRange(month)
            query.where(
                'expense.spentOn >= :start AND expense.spentOn < :end',
                { start, end },
            )
        }

        const total = await query.getCount()

        // One row per expense: join the items only to count and sum them.
        const rows = await query
            .leftJoin('expense.items', 'item')
            .select('expense.id', 'id')
            .addSelect('expense.spentOn', 'spentOn')
            .addSelect('expense.note', 'note')
            .addSelect('expense.createdAt', 'createdAt')
            .addSelect('COUNT(item.id)', 'itemCount')
            .addSelect('COALESCE(SUM(item.lineTotal), 0)', 'total')
            .groupBy('expense.id')
            .orderBy('expense.spentOn', 'DESC')
            .addOrderBy('expense.id', 'DESC')
            .offset((currentPage - 1) * perPage)
            .limit(perPage)
            .getRawMany<ExpenseSummary>()

        // COUNT and SUM come back from Postgres as strings.
        const data = rows.map((row) => ({
            ...row,
            itemCount: Number(row.itemCount),
            total: Number(row.total),
        }))
        return { data, total, currentPage, perPage }
    }

    /** Creates an expense with its items in one transaction. `spentOn` defaults to today. */
    create = (input: CreateExpenseInput) =>
        this.dataSource.transaction(async (manager) => {
            await assertProductsExist(manager, input.items)

            const expense = await manager.save(Expense, {
                spentOn: input.spentOn ?? todayInAppTz(),
                note: input.note ?? null,
            })
            await manager.insert(
                ExpenseItem,
                input.items.map((item) => ({
                    ...itemValues(item),
                    expenseId: expense.id,
                })),
            )
            return this.load(manager, expense.id)
        })

    /**
     * Updates an expense. Returns null if it does not exist.
     * When `items` is sent it is the full new list: lines with an `id` are
     * changed, lines without one are added, and missing lines are deleted.
     * Lines are changed in place (not deleted and re-added) so links to them,
     * like a paid recurring expense, stay intact.
     */
    update = (id: number, input: UpdateExpenseInput) =>
        this.dataSource.transaction(async (manager) => {
            const expense = await manager.findOne(Expense, {
                where: { id },
                relations: { items: true },
            })
            if (!expense) return null

            if (input.items) {
                await this.replaceItems(manager, expense, input.items)
            }

            if (input.spentOn !== undefined) expense.spentOn = input.spentOn
            if (input.note !== undefined) expense.note = input.note
            // Save without the relation so TypeORM does not touch the items again.
            delete expense.items
            await manager.save(Expense, expense)

            return this.load(manager, id)
        })

    /** Applies the full new item list of `expense` (see `update`). */
    private replaceItems = async (
        manager: EntityManager,
        expense: Expense,
        items: ExpenseItemInput[],
    ) => {
        const existingIds = new Set((expense.items ?? []).map((i) => i.id))
        const foreign = items.filter(
            (item) => item.id !== undefined && !existingIds.has(item.id),
        )
        if (foreign.length > 0) {
            throw createHttpError(
                400,
                `Item does not belong to this expense: ${foreign.map((i) => i.id).join(', ')}`,
            )
        }
        await assertProductsExist(manager, items)

        const keptIds = new Set(items.map((item) => item.id))
        const removedIds = [...existingIds].filter(
            (itemId) => !keptIds.has(itemId),
        )
        if (removedIds.length > 0) {
            await manager.delete(ExpenseItem, { id: In(removedIds) })
        }

        for (const item of items) {
            if (item.id === undefined) {
                await manager.insert(ExpenseItem, {
                    ...itemValues(item),
                    expenseId: expense.id,
                })
                continue
            }
            await manager.update(ExpenseItem, { id: item.id }, itemValues(item))
        }
    }

    /** Deletes an expense and its items. Returns true if a row was deleted. */
    delete = async (id: number) => {
        const result = await this.dataSource
            .getRepository(Expense)
            .delete({ id })
        return (result.affected ?? 0) > 0
    }
}
