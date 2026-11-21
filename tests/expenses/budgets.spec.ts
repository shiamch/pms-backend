import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { Budget } from '../../src/modules/expenses/budgets/budget.entity'
import {
    currentMonth,
    previousMonth,
} from '../../src/modules/expenses/shared/month'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Budgets', () => {
    let connection: DataSource
    let cookies: string[]
    let bazarId: number
    let billId: number

    const BASE = '/api/v1/admin/budgets'

    const put = (month: string, items: unknown) =>
        request(app)
            .put(`${BASE}/${month}`)
            .set('Cookie', cookies)
            .send({ items })
    const get = (url: string) => request(app).get(url).set('Cookie', cookies)
    const copy = (month: string) =>
        request(app)
            .post(`${BASE}/${month}/copy-previous`)
            .set('Cookie', cookies)

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies

        const category = async (name: string) =>
            (
                await request(app)
                    .post('/api/v1/admin/expense-categories')
                    .set('Cookie', cookies)
                    .send({ name })
            ).body.id as number
        bazarId = await category('বাজার')
        billId = await category('বিল')
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('return 401 for visitors', async () => {
        const response = await request(app).get(BASE)
        expect(response.statusCode).toBe(401)
    })

    it('return an empty current month when nothing is set', async () => {
        const response = await get(BASE)

        expect(response.statusCode).toBe(200)
        expect(response.body).toEqual({
            month: currentMonth(),
            total: 0,
            items: [],
        })
    })

    it('set a month and read it back with the total', async () => {
        const saved = await put('2026-11', [
            { categoryId: bazarId, amount: 1200000 },
            { categoryId: billId, amount: 300000, note: 'বিদ্যুৎ + গ্যাস' },
        ])
        const read = await get(`${BASE}?month=2026-11`)

        expect(saved.statusCode).toBe(200)
        expect(read.body.month).toBe('2026-11')
        expect(read.body.total).toBe(1500000)
        expect(read.body.items).toHaveLength(2)
        expect(read.body.items[0]).toMatchObject({
            month: '2026-11',
            amount: 1200000,
            category: { name: 'বাজার' },
        })
        expect(read.body.items[1].note).toBe('বিদ্যুৎ + গ্যাস')
    })

    it('replace the whole month: update, add and remove categories', async () => {
        await put('2026-11', [{ categoryId: bazarId, amount: 1200000 }])
        const firstId = (await get(`${BASE}?month=2026-11`)).body.items[0].id

        const updated = await put('2026-11', [
            { categoryId: billId, amount: 300000 },
        ])
        expect(updated.body.items).toHaveLength(1)
        expect(updated.body.items[0].categoryId).toBe(billId)
        expect(updated.body.total).toBe(300000)

        const changed = await put('2026-11', [
            { categoryId: billId, amount: 350000 },
        ])
        expect(changed.body.items[0].amount).toBe(350000)
        expect(
            await connection.getRepository(Budget).findOneBy({ id: firstId }),
        ).toBeNull()

        const cleared = await put('2026-11', [])
        expect(cleared.body.total).toBe(0)
    })

    it('keep other months untouched', async () => {
        await put('2026-10', [{ categoryId: bazarId, amount: 1000000 }])
        await put('2026-11', [{ categoryId: bazarId, amount: 1200000 }])

        const october = await get(`${BASE}?month=2026-10`)
        expect(october.body.total).toBe(1000000)
    })

    it('validate the month, amounts and duplicate categories', async () => {
        const badMonth = await put('2026-13', [])
        const badAmount = await put('2026-11', [
            { categoryId: bazarId, amount: 0 },
        ])
        const duplicate = await put('2026-11', [
            { categoryId: bazarId, amount: 100 },
            { categoryId: bazarId, amount: 200 },
        ])
        const unknown = await put('2026-11', [
            { categoryId: 9999, amount: 100 },
        ])

        expect(badMonth.statusCode).toBe(400)
        expect(badAmount.statusCode).toBe(400)
        expect(duplicate.statusCode).toBe(400)
        expect(unknown.statusCode).toBe(400)
        expect(await connection.getRepository(Budget).count()).toBe(0)
    })

    it('copy the previous month, skipping deactivated categories', async () => {
        await put('2026-12', [
            { categoryId: bazarId, amount: 1200000, note: 'x' },
            { categoryId: billId, amount: 300000 },
        ])
        await request(app)
            .patch(`/api/v1/admin/expense-categories/${billId}`)
            .set('Cookie', cookies)
            .send({ isActive: false })

        // Crosses the year boundary: 2027-01 copies from 2026-12.
        const response = await copy('2027-01')

        expect(previousMonth('2027-01')).toBe('2026-12')
        expect(response.statusCode).toBe(201)
        expect(response.body.month).toBe('2027-01')
        expect(response.body.total).toBe(1200000)
        expect(response.body.items).toHaveLength(1)
        expect(response.body.items[0]).toMatchObject({
            categoryId: bazarId,
            note: 'x',
        })
    })

    it('refuse to copy over an existing budget or from an empty month', async () => {
        await put('2026-10', [{ categoryId: bazarId, amount: 100 }])
        await put('2026-11', [{ categoryId: bazarId, amount: 200 }])

        const existing = await copy('2026-11')
        // September is empty and so is August, its previous month.
        const empty = await copy('2026-09')

        expect(existing.statusCode).toBe(409)
        expect(empty.statusCode).toBe(404)
    })

    it('refuse to delete a category that has a budget', async () => {
        await put('2026-11', [{ categoryId: bazarId, amount: 100 }])

        const response = await request(app)
            .delete(`/api/v1/admin/expense-categories/${bazarId}`)
            .set('Cookie', cookies)

        expect(response.statusCode).toBe(409)
    })
})
