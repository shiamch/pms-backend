import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import {
    currentMonth,
    todayInAppTz,
    weekStartSaturday,
} from '../../src/modules/expenses/shared/month'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

/**
 * Fixed data for October 2026 (a past month, so the numbers do not depend
 * on today's date). 1 Oct 2026 is a Thursday.
 *
 * Categories: বাজার (budget ৳12,000), বাসা (budget ৳15,000), অন্যান্য (no budget)
 * October:   03 Oct চাল ৳500 + gift ৳200 (one trip), 10 Oct চাল ৳300, 31 Oct চাল ৳100
 * September: 05 Sep চাল ৳400, rent paid ৳15,000, electricity paid ৳1,200
 * October recurring: rent still due, electricity skipped
 */
describe('Expense reports', () => {
    let connection: DataSource
    let cookies: string[]

    const post = async (url: string, body: Record<string, unknown> = {}) =>
        (await request(app).post(url).set('Cookie', cookies).send(body)).body
    const get = (url: string) => request(app).get(url).set('Cookie', cookies)

    const seed = async () => {
        const category = async (name: string) =>
            (await post('/api/v1/admin/expense-categories', { name })).id
        const bazar = await category('বাজার')
        const home = await category('বাসা')
        const other = await category('অন্যান্য')

        const product = async (name: string, categoryId: number) =>
            (await post('/api/v1/admin/products', { name, categoryId })).id
        const rice = await product('চাল', bazar)
        const rent = await product('বাসা ভাড়া', home)
        const electricity = await product('বিদ্যুৎ বিল', home)
        const gift = await product('উপহার', other)

        const expense = (spentOn: string, items: unknown[]) =>
            post('/api/v1/admin/expenses', { spentOn, items })
        await expense('2026-09-05', [{ productId: rice, lineTotal: 40000 }])
        await expense('2026-10-03', [
            { productId: rice, lineTotal: 50000 },
            { productId: gift, lineTotal: 20000 },
        ])
        await expense('2026-10-10', [{ productId: rice, lineTotal: 30000 }])
        await expense('2026-10-31', [{ productId: rice, lineTotal: 10000 }])

        const recurring = async (productId: number, dueDay: number) =>
            (
                await post('/api/v1/admin/recurring-expenses', {
                    productId,
                    dueDay,
                })
            ).id
        const rentId = await recurring(rent, 5)
        const electricityId = await recurring(electricity, 10)
        await post(`/api/v1/admin/recurring-expenses/${rentId}/pay`, {
            month: '2026-09',
            spentOn: '2026-09-05',
            lineTotal: 1500000,
        })
        await post(`/api/v1/admin/recurring-expenses/${electricityId}/pay`, {
            month: '2026-09',
            spentOn: '2026-09-10',
            lineTotal: 120000,
        })
        await post(`/api/v1/admin/recurring-expenses/${electricityId}/skip`, {
            month: '2026-10',
        })

        await request(app)
            .put('/api/v1/admin/budgets/2026-10')
            .set('Cookie', cookies)
            .send({
                items: [
                    { categoryId: bazar, amount: 1200000 },
                    { categoryId: home, amount: 1500000 },
                ],
            })
    }

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('return 401 for visitors and 400 for a bad month', async () => {
        const visitor = await request(app).get(
            '/api/v1/admin/expense-reports/dashboard',
        )
        const badMonth = await get(
            '/api/v1/admin/expense-reports/dashboard?month=2026-1',
        )

        expect(visitor.statusCode).toBe(401)
        expect(badMonth.statusCode).toBe(400)
    })

    describe('dashboard', () => {
        it('sum budget, spending and the still-due rent into the summary', async () => {
            await seed()
            const response = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-10',
            )

            expect(response.statusCode).toBe(200)
            expect(response.body.month).toBe('2026-10')
            expect(response.body.summary).toEqual({
                budget: 2700000,
                spent: 110000,
                upcoming: 1500000,
                // 27,000 - 1,100 - 15,000
                remaining: 1090000,
            })
        })

        it('list only the due recurring expense with its last amount (skipped ones drop out)', async () => {
            await seed()
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-10',
            )

            expect(body.pendingRecurring).toHaveLength(1)
            expect(body.pendingRecurring[0]).toMatchObject({
                product: 'বাসা ভাড়া',
                dueDay: 5,
                lastAmount: 1500000,
            })
        })

        it('show categories with a budget, spending or an upcoming payment', async () => {
            await seed()
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-10',
            )
            const byName = (name: string) =>
                body.categories.find((c: { name: string }) => c.name === name)

            expect(body.categories).toHaveLength(3)
            expect(byName('বাজার')).toMatchObject({
                budget: 1200000,
                spent: 90000,
                upcoming: 0,
            })
            expect(byName('বাসা')).toMatchObject({
                budget: 1500000,
                spent: 0,
                upcoming: 1500000,
            })
            // Spending without a budget is still shown.
            expect(byName('অন্যান্য')).toMatchObject({
                budget: null,
                spent: 20000,
            })
        })

        it('fill every day of the month and list the latest expenses', async () => {
            await seed()
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-10',
            )

            expect(body.daily).toHaveLength(31)
            expect(body.daily[0]).toEqual({ date: '2026-10-01', total: 0 })
            expect(body.daily[2]).toEqual({ date: '2026-10-03', total: 70000 })
            expect(body.recent).toHaveLength(3)
            expect(body.recent[0]).toMatchObject({
                spentOn: '2026-10-31',
                total: 10000,
            })
            expect(body.recent[2]).toMatchObject({
                spentOn: '2026-10-03',
                itemCount: 2,
            })
        })

        it('compare a past month with the whole previous month, cut at its last day', async () => {
            await seed()
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-10',
            )

            // October has 31 days, September only 30.
            expect(body.comparison).toEqual({
                throughDay: 31,
                spent: 110000,
                previousSpent: 1660000,
                difference: 110000 - 1660000,
            })
        })

        it('return null budget and remaining for a month without a budget', async () => {
            await seed()
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard?month=2026-09',
            )

            expect(body.summary.budget).toBeNull()
            expect(body.summary.remaining).toBeNull()
            expect(body.summary.spent).toBe(1660000)
            // Both September bills are paid, so nothing is due.
            expect(body.pendingRecurring).toHaveLength(0)
        })

        it('default to the current month and compare up to today', async () => {
            const { body } = await get(
                '/api/v1/admin/expense-reports/dashboard',
            )

            expect(body.month).toBe(currentMonth())
            expect(body.comparison.throughDay).toBe(
                Number(todayInAppTz().slice(8, 10)),
            )
            expect(body.summary).toEqual({
                budget: null,
                spent: 0,
                upcoming: 0,
                remaining: null,
            })
        })
    })

    describe('weekly', () => {
        it('start weeks on Saturday', () => {
            expect(weekStartSaturday('2026-10-03')).toBe('2026-10-03') // Saturday
            expect(weekStartSaturday('2026-10-09')).toBe('2026-10-03') // Friday
            expect(weekStartSaturday('2026-10-01')).toBe('2026-09-26') // Thursday
        })

        it('group a month into Saturday-to-Friday weeks cut at the month edges', async () => {
            await seed()
            const response = await get(
                '/api/v1/admin/expense-reports/weekly?month=2026-10',
            )

            expect(response.statusCode).toBe(200)
            expect(response.body.total).toBe(110000)
            expect(response.body.weeks).toEqual([
                { start: '2026-10-01', end: '2026-10-02', total: 0 },
                { start: '2026-10-03', end: '2026-10-09', total: 70000 },
                { start: '2026-10-10', end: '2026-10-16', total: 30000 },
                { start: '2026-10-17', end: '2026-10-23', total: 0 },
                { start: '2026-10-24', end: '2026-10-30', total: 0 },
                { start: '2026-10-31', end: '2026-10-31', total: 10000 },
            ])
        })
    })
})
