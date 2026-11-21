import { DataSource } from 'typeorm'
import { Budget } from '../budgets/budget.entity'
import { ExpenseCategory } from '../catalog/expense-category.entity'
import { ExpenseService } from '../expenses/expense.service'
import { RecurringExpense } from '../recurring/recurring-expense.entity'
import { RecurringService } from '../recurring/recurring.service'
import {
    currentMonth,
    datesOfMonth,
    daysInMonth,
    monthRange,
    previousMonth,
    todayInAppTz,
    weekStartSaturday,
} from '../shared/month'

/** How many latest expenses the dashboard shows. */
const RECENT_LIMIT = 10

/** Adds `amount` to the value stored under `key` (starting from 0). */
const addTo = <K>(map: Map<K, number>, key: K, amount: number) =>
    map.set(key, (map.get(key) ?? 0) + amount)

/** The day after a `YYYY-MM-DD` date, for exclusive range ends. */
const nextDate = (date: string) => {
    const day = new Date(`${date}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + 1)
    return day.toISOString().slice(0, 10)
}

export class ReportService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly expenseService: ExpenseService,
        private readonly recurringService: RecurringService,
    ) {}

    /**
     * Total spent per day in `[start, end)`, keyed by `YYYY-MM-DD`.
     * Days without expenses have no entry; callers fill them with 0.
     */
    private dailyTotals = async (start: string, end: string) => {
        const rows: { date: string; total: string }[] =
            await this.dataSource.query(
                `SELECT e."spentOn" AS date, SUM(i."lineTotal") AS total
                   FROM expenses e
                   JOIN expense_items i ON i."expenseId" = e.id
                  WHERE e."spentOn" >= $1 AND e."spentOn" < $2
                  GROUP BY e."spentOn"`,
                [start, end],
            )
        return new Map(rows.map((row) => [row.date, Number(row.total)]))
    }

    /** Total spent per category in `[start, end)`, keyed by category id. */
    private categoryTotals = async (start: string, end: string) => {
        // The category comes from the product's current category.
        const rows: { categoryId: number; total: string }[] =
            await this.dataSource.query(
                `SELECT p."categoryId" AS "categoryId", SUM(i."lineTotal") AS total
                   FROM expenses e
                   JOIN expense_items i ON i."expenseId" = e.id
                   JOIN products p ON p.id = i."productId"
                  WHERE e."spentOn" >= $1 AND e."spentOn" < $2
                  GROUP BY p."categoryId"`,
                [start, end],
            )
        return new Map(rows.map((row) => [row.categoryId, Number(row.total)]))
    }

    /** Sum spent in `[start, end)`. */
    private spentBetween = async (start: string, end: string) => {
        const [row]: { total: string | null }[] = await this.dataSource.query(
            `SELECT SUM(i."lineTotal") AS total
               FROM expenses e
               JOIN expense_items i ON i."expenseId" = e.id
              WHERE e."spentOn" >= $1 AND e."spentOn" < $2`,
            [start, end],
        )
        return Number(row?.total ?? 0)
    }

    /**
     * Active recurring expenses with no answer (paid or skipped) for the
     * month yet, each with the amount it is expected to cost (`lastAmount`).
     */
    private pendingRecurring = async (month: string) => {
        const pending = await this.dataSource
            .getRepository(RecurringExpense)
            .createQueryBuilder('recurring')
            .innerJoinAndSelect('recurring.product', 'product')
            .where('recurring.isActive = true')
            .andWhere(
                `NOT EXISTS (SELECT 1 FROM recurring_occurrences o
                              WHERE o."recurringExpenseId" = recurring.id
                                AND o.month = :monthStart)`,
                { monthStart: monthRange(month).start },
            )
            .orderBy('recurring.dueDay', 'ASC')
            .addOrderBy('recurring.id', 'ASC')
            .getMany()

        const amounts = await this.recurringService.lastAmounts(
            pending.map((r) => r.id),
        )
        return pending.map((r) => ({
            id: r.id,
            productId: r.productId,
            product: r.product?.name ?? '',
            categoryId: r.product?.categoryId ?? 0,
            dueDay: r.dueDay,
            note: r.note,
            lastAmount: amounts.get(r.id) ?? null,
        }))
    }

    /**
     * Spending so far this month against the same days of last month.
     * For the current month that is day 1 to today; for any other month the
     * whole month. A shorter previous month is cut at its last day.
     */
    private comparison = async (month: string) => {
        const throughDay =
            month === currentMonth()
                ? Number(todayInAppTz().slice(8, 10))
                : daysInMonth(month)
        const previous = previousMonth(month)
        const previousDay = Math.min(throughDay, daysInMonth(previous))
        const day = (m: string, d: number) =>
            `${m}-${String(d).padStart(2, '0')}`

        const [spent, previousSpent] = await Promise.all([
            this.spentBetween(
                monthRange(month).start,
                nextDate(day(month, throughDay)),
            ),
            this.spentBetween(
                monthRange(previous).start,
                nextDate(day(previous, previousDay)),
            ),
        ])
        return {
            throughDay,
            spent,
            previousSpent,
            difference: spent - previousSpent,
        }
    }

    /**
     * Everything the expense dashboard shows for one `YYYY-MM` month, in one
     * response so every number comes from the same moment.
     */
    dashboard = async (month: string) => {
        const { start, end } = monthRange(month)

        const [
            budgets,
            categories,
            spentByCategory,
            daily,
            pending,
            comparison,
            recent,
        ] = await Promise.all([
            this.dataSource.getRepository(Budget).find({ where: { month } }),
            this.dataSource.getRepository(ExpenseCategory).find(),
            this.categoryTotals(start, end),
            this.dailyTotals(start, end),
            this.pendingRecurring(month),
            this.comparison(month),
            this.expenseService.list({
                month,
                currentPage: 1,
                perPage: RECENT_LIMIT,
            }),
        ])

        const budgetByCategory = new Map(
            budgets.map((b) => [b.categoryId, b.amount]),
        )
        const upcomingByCategory = new Map<number, number>()
        for (const r of pending) {
            addTo(upcomingByCategory, r.categoryId, r.lastAmount ?? 0)
        }

        // A category is shown when it has a budget, spending or an upcoming
        // payment, so spending without a budget never disappears.
        const categoryRows = categories
            .filter(
                (c) =>
                    budgetByCategory.has(c.id) ||
                    spentByCategory.has(c.id) ||
                    upcomingByCategory.has(c.id),
            )
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => ({
                id: c.id,
                name: c.name,
                budget: budgetByCategory.get(c.id) ?? null,
                spent: spentByCategory.get(c.id) ?? 0,
                upcoming: upcomingByCategory.get(c.id) ?? 0,
            }))

        const sum = (values: Iterable<number>) =>
            [...values].reduce((total, value) => total + value, 0)
        const spent = sum(spentByCategory.values())
        const upcoming = sum(upcomingByCategory.values())
        // No budget set for the month: there is nothing to compare against.
        const budget =
            budgets.length > 0 ? sum(budgetByCategory.values()) : null

        return {
            month,
            summary: {
                budget,
                spent,
                upcoming,
                remaining: budget === null ? null : budget - spent - upcoming,
            },
            comparison,
            pendingRecurring: pending,
            categories: categoryRows,
            daily: datesOfMonth(month).map((date) => ({
                date,
                total: daily.get(date) ?? 0,
            })),
            recent: recent.data,
        }
    }

    /**
     * Spending per week (Saturday to Friday) for a `YYYY-MM` month. Weeks are
     * cut at the month's edges, so the first and last can be shorter.
     */
    weekly = async (month: string) => {
        const { start, end } = monthRange(month)
        const daily = await this.dailyTotals(start, end)

        const weeks = new Map<
            string,
            { start: string; end: string; total: number }
        >()
        for (const date of datesOfMonth(month)) {
            // The first week of the month starts on the 1st, not the Saturday before.
            const saturday = weekStartSaturday(date)
            const weekStart = saturday < start ? start : saturday
            const week = weeks.get(weekStart) ?? {
                start: weekStart,
                end: date,
                total: 0,
            }
            week.end = date
            week.total += daily.get(date) ?? 0
            weeks.set(weekStart, week)
        }

        const list = [...weeks.values()]
        return {
            month,
            total: list.reduce((total, week) => total + week.total, 0),
            weeks: list,
        }
    }
}
