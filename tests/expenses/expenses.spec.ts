import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { Expense } from '../../src/modules/expenses/expenses/expense.entity'
import { ExpenseItem } from '../../src/modules/expenses/expenses/expense-item.entity'
import { todayInAppTz } from '../../src/modules/expenses/shared/month'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Expenses', () => {
    let connection: DataSource
    let cookies: string[]
    let riceId: number
    let eggId: number
    let rentId: number

    const post = (url: string, body: Record<string, unknown>) =>
        request(app).post(url).set('Cookie', cookies).send(body)

    const createExpense = (body: Record<string, unknown>) =>
        post('/api/v1/admin/expenses', body)

    beforeAll(async () => {
        connection = await AppDataSource.initialize()
    })

    beforeEach(async () => {
        await resetDatabase(connection)
        await createOwner(connection)
        cookies = (await loginAsOwner()).cookies

        const category = await post('/api/v1/admin/expense-categories', {
            name: 'বাজার',
        })
        const product = async (name: string) =>
            (
                await post('/api/v1/admin/products', {
                    name,
                    categoryId: category.body.id,
                })
            ).body.id as number
        riceId = await product('চাল')
        eggId = await product('ডিম')
        rentId = await product('বাসা ভাড়া')
    })

    afterAll(async () => {
        await connection.destroy()
    })

    it('return 401 for visitors', async () => {
        const response = await request(app).get('/api/v1/admin/expenses')
        expect(response.statusCode).toBe(401)
    })

    it('create a shopping trip with several items and return the total', async () => {
        const response = await createExpense({
            spentOn: '2026-11-21',
            note: 'কারওয়ান বাজার',
            items: [
                {
                    productId: riceId,
                    quantity: 5,
                    unit: 'kg',
                    unitPrice: 7500,
                    lineTotal: 37500,
                },
                {
                    productId: eggId,
                    quantity: 1.5,
                    unit: 'dozen',
                    lineTotal: 22000,
                },
            ],
        })

        expect(response.statusCode).toBe(201)
        expect(response.body.spentOn).toBe('2026-11-21')
        expect(response.body.total).toBe(59500)
        expect(response.body.items).toHaveLength(2)
        expect(response.body.items[0].product.name).toBe('চাল')
        expect(response.body.items[1].quantity).toBe(1.5)
        expect(response.body.items[1].unitPrice).toBeNull()
    })

    it('default spentOn to today and quantity to 1', async () => {
        const response = await createExpense({
            items: [{ productId: rentId, lineTotal: 1500000 }],
        })

        expect(response.statusCode).toBe(201)
        expect(response.body.spentOn).toBe(todayInAppTz())
        expect(response.body.items[0].quantity).toBe(1)
        expect(response.body.items[0].unit).toBeNull()
    })

    it('validate the body', async () => {
        const response = await createExpense({
            spentOn: '2026-02-30',
            items: [
                { productId: riceId, quantity: 0, lineTotal: 10.5 },
                { productId: riceId, unit: 'bag', lineTotal: 100 },
            ],
        })
        const noItems = await createExpense({ items: [] })

        expect(response.statusCode).toBe(400)
        const fields = response.body.errors.map((e: { path: string }) => e.path)
        expect(fields).toEqual(
            expect.arrayContaining([
                'spentOn',
                'items[0].quantity',
                'items[0].lineTotal',
                'items[1].unit',
            ]),
        )
        expect(noItems.statusCode).toBe(400)
    })

    it('return 400 for an unknown product and save nothing', async () => {
        const response = await createExpense({
            items: [
                { productId: riceId, lineTotal: 100 },
                { productId: 9999, lineTotal: 100 },
            ],
        })

        expect(response.statusCode).toBe(400)
        expect(await connection.getRepository(Expense).count()).toBe(0)
        expect(await connection.getRepository(ExpenseItem).count()).toBe(0)
    })

    it('list newest first with item count and total, filterable by month', async () => {
        await createExpense({
            spentOn: '2026-10-31',
            items: [{ productId: riceId, lineTotal: 100 }],
        })
        await createExpense({
            spentOn: '2026-11-01',
            items: [
                { productId: riceId, lineTotal: 200 },
                { productId: eggId, lineTotal: 300 },
            ],
        })
        await createExpense({
            spentOn: '2026-11-30',
            items: [{ productId: eggId, lineTotal: 400 }],
        })

        const november = await request(app)
            .get('/api/v1/admin/expenses?month=2026-11')
            .set('Cookie', cookies)
        const all = await request(app)
            .get('/api/v1/admin/expenses?perPage=2')
            .set('Cookie', cookies)
        const badMonth = await request(app)
            .get('/api/v1/admin/expenses?month=2026-13')
            .set('Cookie', cookies)

        expect(november.body.total).toBe(2)
        expect(november.body.data[0]).toMatchObject({
            spentOn: '2026-11-30',
            itemCount: 1,
            total: 400,
        })
        expect(november.body.data[1]).toMatchObject({
            spentOn: '2026-11-01',
            itemCount: 2,
            total: 500,
        })
        expect(all.body.total).toBe(3)
        expect(all.body.data).toHaveLength(2)
        expect(badMonth.statusCode).toBe(400)
    })

    it('update the item list in place: change, add and remove lines', async () => {
        const created = await createExpense({
            spentOn: '2026-11-21',
            items: [
                { productId: riceId, lineTotal: 37500 },
                { productId: eggId, lineTotal: 15000 },
            ],
        })
        const [rice, egg] = created.body.items

        const response = await request(app)
            .patch(`/api/v1/admin/expenses/${created.body.id}`)
            .set('Cookie', cookies)
            .send({
                note: 'দাম কমালো',
                items: [
                    { id: rice.id, productId: riceId, lineTotal: 37000 },
                    { productId: rentId, lineTotal: 500 },
                ],
            })

        expect(response.statusCode).toBe(200)
        expect(response.body.note).toBe('দাম কমালো')
        expect(response.body.spentOn).toBe('2026-11-21')
        expect(response.body.total).toBe(37500)
        expect(response.body.items).toHaveLength(2)
        // The kept line keeps its id; the removed one is gone.
        expect(response.body.items[0].id).toBe(rice.id)
        expect(response.body.items[0].lineTotal).toBe(37000)
        expect(
            await connection
                .getRepository(ExpenseItem)
                .findOneBy({ id: egg.id }),
        ).toBeNull()
    })

    it('keep the items when only the date changes', async () => {
        const created = await createExpense({
            spentOn: '2026-11-21',
            items: [{ productId: riceId, lineTotal: 100 }],
        })

        const response = await request(app)
            .patch(`/api/v1/admin/expenses/${created.body.id}`)
            .set('Cookie', cookies)
            .send({ spentOn: '2026-11-20' })

        expect(response.statusCode).toBe(200)
        expect(response.body.spentOn).toBe('2026-11-20')
        expect(response.body.items).toHaveLength(1)
    })

    it('reject an item id that belongs to another expense', async () => {
        const first = await createExpense({
            items: [{ productId: riceId, lineTotal: 100 }],
        })
        const second = await createExpense({
            items: [{ productId: eggId, lineTotal: 200 }],
        })

        const response = await request(app)
            .patch(`/api/v1/admin/expenses/${second.body.id}`)
            .set('Cookie', cookies)
            .send({
                items: [
                    {
                        id: first.body.items[0].id,
                        productId: riceId,
                        lineTotal: 1,
                    },
                ],
            })

        expect(response.statusCode).toBe(400)
        const untouched = await request(app)
            .get(`/api/v1/admin/expenses/${first.body.id}`)
            .set('Cookie', cookies)
        expect(untouched.body.total).toBe(100)
    })

    it('delete an expense with its items and 404 afterwards', async () => {
        const created = await createExpense({
            items: [{ productId: riceId, lineTotal: 100 }],
        })
        const url = `/api/v1/admin/expenses/${created.body.id}`

        const removed = await request(app).delete(url).set('Cookie', cookies)
        const missing = await request(app).get(url).set('Cookie', cookies)

        expect(removed.statusCode).toBe(204)
        expect(missing.statusCode).toBe(404)
        expect(await connection.getRepository(ExpenseItem).count()).toBe(0)
    })

    it('refuse to delete a product that is used in an expense', async () => {
        await createExpense({ items: [{ productId: riceId, lineTotal: 100 }] })

        const response = await request(app)
            .delete(`/api/v1/admin/products/${riceId}`)
            .set('Cookie', cookies)

        expect(response.statusCode).toBe(409)
    })
})
