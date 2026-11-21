import createHttpError from 'http-errors'
import { DataSource, EntityManager, In, Not } from 'typeorm'
import { translateDbErrors } from '../../../common/dbErrors'
import { previousMonth } from '../shared/month'
import { Budget } from './budget.entity'

export interface BudgetItemInput {
    categoryId: number
    amount: number
    note?: string | null
}

/** A month's budget: every category row plus their total. */
export interface MonthBudget {
    month: string
    total: number
    items: Budget[]
}

export class BudgetService {
    constructor(private readonly dataSource: DataSource) {}

    /** Loads the budget rows of a month (by category name) and their total. */
    private load = async (
        manager: EntityManager,
        month: string,
    ): Promise<MonthBudget> => {
        const items = await manager.find(Budget, {
            where: { month },
            relations: { category: true },
            order: { category: { name: 'ASC' } },
        })
        const total = items.reduce((sum, item) => sum + item.amount, 0)
        return { month, total, items }
    }

    /** The budget of a `YYYY-MM` month. A month without budgets has no items and total 0. */
    getMonth = (month: string) => this.load(this.dataSource.manager, month)

    /**
     * Replaces a month's budget with `items` in one transaction: listed
     * categories are created or updated, unlisted ones are removed.
     * An empty list clears the month. Throws 400 for an unknown category.
     */
    replaceMonth = (month: string, items: BudgetItemInput[]) =>
        translateDbErrors(
            this.dataSource.transaction(async (manager) => {
                const categoryIds = items.map((item) => item.categoryId)
                await manager.delete(Budget, {
                    month,
                    ...(categoryIds.length > 0
                        ? { categoryId: Not(In(categoryIds)) }
                        : {}),
                })

                const existing = await manager.find(Budget, {
                    where: { month },
                })
                const byCategory = new Map(
                    existing.map((row) => [row.categoryId, row]),
                )

                for (const item of items) {
                    const row = byCategory.get(item.categoryId)
                    const values = {
                        amount: item.amount,
                        note: item.note ?? null,
                    }
                    if (row) {
                        await manager.update(Budget, { id: row.id }, values)
                        continue
                    }
                    await manager.insert(Budget, {
                        ...values,
                        month,
                        categoryId: item.categoryId,
                    })
                }
                return this.load(manager, month)
            }),
            { foreignKey: createHttpError(400, 'Category not found') },
        )

    /**
     * Starts a month with a copy of the previous month's budget, skipping
     * categories that were deactivated since. Throws 409 if the month
     * already has a budget and 404 if the previous month has none.
     */
    copyPrevious = (month: string) =>
        translateDbErrors(
            this.dataSource.transaction(async (manager) => {
                const alreadySet = await manager.existsBy(Budget, { month })
                if (alreadySet) {
                    throw createHttpError(
                        409,
                        'This month already has a budget',
                    )
                }

                const source = await manager.find(Budget, {
                    where: {
                        month: previousMonth(month),
                        category: { isActive: true },
                    },
                })
                if (source.length === 0) {
                    throw createHttpError(
                        404,
                        'The previous month has no budget to copy',
                    )
                }

                await manager.insert(
                    Budget,
                    source.map((row) => ({
                        month,
                        categoryId: row.categoryId,
                        amount: row.amount,
                        note: row.note,
                    })),
                )
                return this.load(manager, month)
            }),
            // Two copies at the same moment: the UNIQUE constraint stops the second.
            { unique: createHttpError(409, 'This month already has a budget') },
        )
}
