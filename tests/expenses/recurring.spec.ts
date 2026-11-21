import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { Expense } from '../../src/modules/expenses/expenses/expense.entity'
import { RecurringOccurrence } from '../../src/modules/expenses/recurring/recurring-occurrence.entity'
import {
    currentMonth,
    todayInAppTz,
} from '../../src/modules/expenses/shared/month'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Recurring expenses', () => {
    let connection: DataSource
    let cookies: string[]
    let rentProductId: number
    let rentId: number

    const BASE = '/api/v1/admin/recurring-expenses'

    const post = (url: string, body: Record<string, unknown> = {}) =>
        request(app).post(url).set('Cookie', cookies).send(body)
    const get = (url: string) => request(app).get(url).set('Cookie', cookies)

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies

        const category = await post('/api/v1/admin/expense-categories', {
            name: 'বাসা',
        })
        rentProductId = (
            await post('/api/v1/admin/products', {
                name: 'বাসা ভাড়া',
                categoryId: category.body.id,
            })
        ).body.id
        rentId = (await post(BASE, { productId: rentProductId, dueDay: 5 }))
            .body.id
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('return 401 for visitors', async () => {
        const response = await request(app).get(BASE)
        expect(response.statusCode).toBe(401)
    })

    it('create and list with lastAmount null before the first payment', async () => {
        const list = await get(BASE)

        expect(list.statusCode).toBe(200)
        expect(list.body).toHaveLength(1)
        expect(list.body[0]).toMatchObject({
            dueDay: 5,
            isActive: true,
            lastAmount: null,
        })
        expect(list.body[0].product.name).toBe('বাসা ভাড়া')
    })

    it('validate the body and reject an unknown product', async () => {
        const invalid = await post(BASE, {
            productId: rentProductId,
            dueDay: 32,
        })
        const unknown = await post(BASE, { productId: 9999, dueDay: 1 })

        expect(invalid.statusCode).toBe(400)
        expect(unknown.statusCode).toBe(400)
    })

    it('pay a month: create the expense and link it to that month', async () => {
        // November's rent, paid on 5 December.
        const response = await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            spentOn: '2026-12-05',
            lineTotal: 1500000,
        })

        expect(response.statusCode).toBe(201)
        expect(response.body.occurrence).toMatchObject({
            month: '2026-11',
            status: 'paid',
        })
        expect(response.body.expense.spentOn).toBe('2026-12-05')
        expect(response.body.expense.total).toBe(1500000)
        expect(response.body.expense.items[0].productId).toBe(rentProductId)

        const recurring = await get(`${BASE}/${rentId}`)
        expect(recurring.body.lastAmount).toBe(1500000)
        expect(recurring.body.occurrences[0]).toMatchObject({
            month: '2026-11',
            status: 'paid',
        })
    })

    it('default the month to this month and the date to today', async () => {
        const response = await post(`${BASE}/${rentId}/pay`, {
            lineTotal: 1500000,
        })

        expect(response.body.occurrence.month).toBe(currentMonth())
        expect(response.body.expense.spentOn).toBe(todayInAppTz())
    })

    it('return 409 when the same month is paid or skipped twice, and save nothing extra', async () => {
        await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })

        const payAgain = await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })
        const skipAgain = await post(`${BASE}/${rentId}/skip`, {
            month: '2026-11',
        })

        expect(payAgain.statusCode).toBe(409)
        expect(skipAgain.statusCode).toBe(409)
        // The second payment's expense was rolled back.
        expect(await connection.getRepository(Expense).count()).toBe(1)
    })

    it('skip a month without creating an expense, and undo the skip', async () => {
        const skipped = await post(`${BASE}/${rentId}/skip`, {
            month: '2026-12',
            note: 'গ্রামের বাড়িতে',
        })

        expect(skipped.statusCode).toBe(201)
        expect(skipped.body).toMatchObject({
            month: '2026-12',
            status: 'skipped',
            expenseItemId: null,
            note: 'গ্রামের বাড়িতে',
        })
        expect(await connection.getRepository(Expense).count()).toBe(0)

        const undone = await request(app)
            .delete(`${BASE}/${rentId}/occurrences/2026-12`)
            .set('Cookie', cookies)
        const again = await request(app)
            .delete(`${BASE}/${rentId}/occurrences/2026-12`)
            .set('Cookie', cookies)

        expect(undone.statusCode).toBe(204)
        expect(again.statusCode).toBe(404)
    })

    it('refuse to undo a paid month', async () => {
        await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })

        const response = await request(app)
            .delete(`${BASE}/${rentId}/occurrences/2026-11`)
            .set('Cookie', cookies)

        expect(response.statusCode).toBe(409)
    })

    it('use the latest paid month for lastAmount, ignoring skipped months', async () => {
        await post(`${BASE}/${rentId}/pay`, {
            month: '2026-09',
            lineTotal: 1400000,
        })
        await post(`${BASE}/${rentId}/pay`, {
            month: '2026-10',
            lineTotal: 1500000,
        })
        await post(`${BASE}/${rentId}/skip`, { month: '2026-11' })

        const list = await get(BASE)
        expect(list.body[0].lastAmount).toBe(1500000)
    })

    it('make the month due again when its expense is deleted, and follow expense edits', async () => {
        const paid = await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })
        const expenseUrl = `/api/v1/admin/expenses/${paid.body.expense.id}`
        const item = paid.body.expense.items[0]

        // Fix the amount through the normal expense edit: the link survives.
        await request(app)
            .patch(expenseUrl)
            .set('Cookie', cookies)
            .send({
                items: [
                    {
                        id: item.id,
                        productId: rentProductId,
                        lineTotal: 1450000,
                    },
                ],
            })
        expect((await get(`${BASE}/${rentId}`)).body.lastAmount).toBe(1450000)

        await request(app).delete(expenseUrl).set('Cookie', cookies)

        expect(
            await connection.getRepository(RecurringOccurrence).count(),
        ).toBe(0)
        const repay = await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })
        expect(repay.statusCode).toBe(201)
    })

    it('pause with isActive and filter by it', async () => {
        const paused = await request(app)
            .patch(`${BASE}/${rentId}`)
            .set('Cookie', cookies)
            .send({ isActive: false })
        const active = await get(`${BASE}?isActive=true`)

        expect(paused.statusCode).toBe(200)
        expect(paused.body.isActive).toBe(false)
        expect(active.body).toHaveLength(0)
    })

    it('delete a recurring expense but keep its paid expenses', async () => {
        await post(`${BASE}/${rentId}/pay`, {
            month: '2026-11',
            lineTotal: 1500000,
        })

        const removed = await request(app)
            .delete(`${BASE}/${rentId}`)
            .set('Cookie', cookies)
        const missing = await post(`${BASE}/${rentId}/pay`, { lineTotal: 1 })

        expect(removed.statusCode).toBe(204)
        expect(missing.statusCode).toBe(404)
        expect(await connection.getRepository(Expense).count()).toBe(1)
    })

    it('refuse to delete a product used by a recurring expense', async () => {
        const response = await request(app)
            .delete(`/api/v1/admin/products/${rentProductId}`)
            .set('Cookie', cookies)

        expect(response.statusCode).toBe(409)
    })
})
