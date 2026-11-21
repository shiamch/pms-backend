import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { ExpenseCategory } from '../../src/modules/expenses/catalog/expense-category.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Expense catalog', () => {
    let connection: DataSource
    let cookies: string[]

    const createCategory = (body: Record<string, unknown>) =>
        request(app)
            .post('/api/v1/admin/expense-categories')
            .set('Cookie', cookies)
            .send(body)

    const createProduct = (body: Record<string, unknown>) =>
        request(app)
            .post('/api/v1/admin/products')
            .set('Cookie', cookies)
            .send(body)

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

    it('return 401 for visitors', async () => {
        const categories = await request(app).get(
            '/api/v1/admin/expense-categories',
        )
        const products = await request(app)
            .post('/api/v1/admin/products')
            .send({ name: 'চাল', categoryId: 1 })

        expect(categories.statusCode).toBe(401)
        expect(products.statusCode).toBe(401)
        expect(await connection.getRepository(ExpenseCategory).count()).toBe(0)
    })

    describe('categories', () => {
        it('create, list by name and filter by isActive', async () => {
            const created = await createCategory({ name: '  বাজার  ' })
            await createCategory({ name: 'বিল', isActive: false })

            const all = await request(app)
                .get('/api/v1/admin/expense-categories')
                .set('Cookie', cookies)
            const active = await request(app)
                .get('/api/v1/admin/expense-categories?isActive=true')
                .set('Cookie', cookies)

            expect(created.statusCode).toBe(201)
            expect(created.body.name).toBe('বাজার')
            expect(created.body.isActive).toBe(true)
            expect(all.body).toHaveLength(2)
            expect(active.body).toHaveLength(1)
            expect(active.body[0].name).toBe('বাজার')
        })

        it('return 409 for a duplicate name, on create and update', async () => {
            await createCategory({ name: 'বাজার' })
            const other = await createCategory({ name: 'বিল' })

            const duplicate = await createCategory({ name: 'বাজার' })
            const rename = await request(app)
                .patch(`/api/v1/admin/expense-categories/${other.body.id}`)
                .set('Cookie', cookies)
                .send({ name: 'বাজার' })

            expect(duplicate.statusCode).toBe(409)
            expect(rename.statusCode).toBe(409)
        })

        it('validate the body', async () => {
            const response = await createCategory({ name: '', isActive: 'x' })

            expect(response.statusCode).toBe(400)
            const fields = response.body.errors.map(
                (e: { path: string }) => e.path,
            )
            expect(fields).toEqual(expect.arrayContaining(['name', 'isActive']))
        })

        it('refuse to delete a category that has products, but allow deactivating it', async () => {
            const category = await createCategory({ name: 'বাজার' })
            await createProduct({ name: 'চাল', categoryId: category.body.id })

            const removed = await request(app)
                .delete(`/api/v1/admin/expense-categories/${category.body.id}`)
                .set('Cookie', cookies)
            const deactivated = await request(app)
                .patch(`/api/v1/admin/expense-categories/${category.body.id}`)
                .set('Cookie', cookies)
                .send({ isActive: false })

            expect(removed.statusCode).toBe(409)
            expect(deactivated.statusCode).toBe(200)
            expect(deactivated.body.isActive).toBe(false)
        })

        it('delete an unused category and 404 on a missing one', async () => {
            const category = await createCategory({ name: 'বাজার' })
            const url = `/api/v1/admin/expense-categories/${category.body.id}`

            const removed = await request(app)
                .delete(url)
                .set('Cookie', cookies)
            const again = await request(app).delete(url).set('Cookie', cookies)

            expect(removed.statusCode).toBe(204)
            expect(again.statusCode).toBe(404)
        })
    })

    describe('products', () => {
        let categoryId: number

        beforeEach(async () => {
            categoryId = (await createCategory({ name: 'বাজার' })).body.id
        })

        it('create a product with a default unit', async () => {
            const rice = await createProduct({
                name: 'চাল',
                categoryId,
                defaultUnit: 'kg',
            })
            const rent = await createProduct({
                name: 'বাসা ভাড়া',
                categoryId,
            })

            expect(rice.statusCode).toBe(201)
            expect(rice.body.defaultUnit).toBe('kg')
            expect(rent.statusCode).toBe(201)
            expect(rent.body.defaultUnit).toBeNull()
        })

        it('reject an unknown unit and an unknown category', async () => {
            const badUnit = await createProduct({
                name: 'চাল',
                categoryId,
                defaultUnit: 'bag',
            })
            const badCategory = await createProduct({
                name: 'ডিম',
                categoryId: 9999,
            })

            expect(badUnit.statusCode).toBe(400)
            expect(badCategory.statusCode).toBe(400)
        })

        it('return 409 for a duplicate name', async () => {
            await createProduct({ name: 'চাল', categoryId })
            const duplicate = await createProduct({ name: 'চাল', categoryId })

            expect(duplicate.statusCode).toBe(409)
        })

        it('search by part of the name, filter by isActive, include the category', async () => {
            await createProduct({ name: 'মিনিকেট চাল', categoryId })
            await createProduct({ name: 'নাজিরশাইল চাল', categoryId })
            await createProduct({ name: 'ডিম', categoryId, isActive: false })

            const search = await request(app)
                .get(`/api/v1/admin/products?q=${encodeURIComponent('চাল')}`)
                .set('Cookie', cookies)
            const active = await request(app)
                .get('/api/v1/admin/products?isActive=true&perPage=1')
                .set('Cookie', cookies)

            expect(search.body.total).toBe(2)
            expect(search.body.data[0].category.name).toBe('বাজার')
            expect(active.body.total).toBe(2)
            expect(active.body.data).toHaveLength(1)
            expect(active.body.perPage).toBe(1)
        })

        it('update, get and delete a product', async () => {
            const created = await createProduct({ name: 'চাল', categoryId })
            const url = `/api/v1/admin/products/${created.body.id}`

            const updated = await request(app)
                .patch(url)
                .set('Cookie', cookies)
                .send({ defaultUnit: 'kg', isActive: false })
            const fetched = await request(app).get(url).set('Cookie', cookies)
            const removed = await request(app)
                .delete(url)
                .set('Cookie', cookies)
            const missing = await request(app).get(url).set('Cookie', cookies)

            expect(updated.statusCode).toBe(200)
            expect(updated.body.defaultUnit).toBe('kg')
            expect(updated.body.isActive).toBe(false)
            expect(fetched.body.category.id).toBe(categoryId)
            expect(removed.statusCode).toBe(204)
            expect(missing.statusCode).toBe(404)
        })
    })
})
