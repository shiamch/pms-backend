import request from 'supertest'
import { DataSource } from 'typeorm'
import app from '../../src/app'
import { AppDataSource } from '../../src/config/data-source'
import { Blog } from '../../src/modules/blogs/blog.entity'
import { createOwner, loginAsOwner, resetDatabase } from '../utils'

describe('Blogs', () => {
    let connection: DataSource
    let cookies: string[]

    /** Creates a post through the admin API. */
    const createPost = (body: Record<string, unknown>) =>
        request(app)
            .post('/api/v1/admin/blogs')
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

    describe('admin routes', () => {
        it('return 401 for visitors', async () => {
            const list = await request(app).get('/api/v1/admin/blogs')
            const create = await request(app)
                .post('/api/v1/admin/blogs')
                .send({ title: 'x', content: 'y' })

            expect(list.statusCode).toBe(401)
            expect(create.statusCode).toBe(401)
            expect(await connection.getRepository(Blog).count()).toBe(0)
        })

        it('create a draft by default with a generated slug', async () => {
            const response = await createPost({
                title: 'Hello World!',
                content: 'Body',
            })

            expect(response.statusCode).toBe(201)
            expect(response.body.status).toBe('draft')
            expect(response.body.slug).toBe('hello-world')
            expect(response.body.publishedAt).toBeNull()
        })

        it('keep Bangla titles in the slug and make slugs unique', async () => {
            const first = await createPost({
                title: 'আমার প্রথম পোস্ট',
                content: 'x',
            })
            const second = await createPost({
                title: 'আমার প্রথম পোস্ট',
                content: 'y',
            })

            expect(first.body.slug).toBe('আমার-প্রথম-পোস্ট')
            expect(second.body.slug).toBe('আমার-প্রথম-পোস্ট-2')
        })

        it('validate the body', async () => {
            const response = await createPost({
                content: 'no title',
                status: 'archived',
            })

            expect(response.statusCode).toBe(400)
            const fields = response.body.errors.map(
                (e: { path: string }) => e.path,
            )
            expect(fields).toEqual(expect.arrayContaining(['title', 'status']))
        })

        it('list drafts and published posts, filterable by status', async () => {
            await createPost({ title: 'Draft', content: 'x' })
            await createPost({
                title: 'Live',
                content: 'x',
                status: 'published',
            })

            const all = await request(app)
                .get('/api/v1/admin/blogs')
                .set('Cookie', cookies)
            const drafts = await request(app)
                .get('/api/v1/admin/blogs?status=draft')
                .set('Cookie', cookies)

            expect(all.body.total).toBe(2)
            expect(drafts.body.total).toBe(1)
            expect(drafts.body.data[0].title).toBe('Draft')
        })

        it('set publishedAt when a draft is published', async () => {
            const created = await createPost({ title: 'Soon', content: 'x' })
            const response = await request(app)
                .patch(`/api/v1/admin/blogs/${created.body.id}`)
                .set('Cookie', cookies)
                .send({ status: 'published' })

            expect(response.statusCode).toBe(200)
            expect(response.body.status).toBe('published')
            expect(response.body.publishedAt).not.toBeNull()
        })

        it('delete a post and 404 on a missing one', async () => {
            const created = await createPost({ title: 'Bye', content: 'x' })
            const removed = await request(app)
                .delete(`/api/v1/admin/blogs/${created.body.id}`)
                .set('Cookie', cookies)
            const again = await request(app)
                .delete(`/api/v1/admin/blogs/${created.body.id}`)
                .set('Cookie', cookies)

            expect(removed.statusCode).toBe(204)
            expect(again.statusCode).toBe(404)
        })
    })

    describe('public routes', () => {
        it('list only published posts with pagination', async () => {
            await createPost({ title: 'Draft', content: 'x' })
            await createPost({
                title: 'One',
                content: 'x',
                status: 'published',
            })
            await createPost({
                title: 'Two',
                content: 'x',
                status: 'published',
            })

            const response = await request(app).get(
                '/api/v1/blogs?perPage=1&currentPage=1&status=draft',
            )

            expect(response.statusCode).toBe(200)
            expect(response.body.total).toBe(2)
            expect(response.body.data).toHaveLength(1)
            expect(response.body.data[0].status).toBe('published')
        })

        it('show a published post by slug but hide drafts', async () => {
            await createPost({
                title: 'Live post',
                content: 'x',
                status: 'published',
            })
            await createPost({ title: 'Secret draft', content: 'x' })

            const live = await request(app).get('/api/v1/blogs/live-post')
            const draft = await request(app).get('/api/v1/blogs/secret-draft')

            expect(live.statusCode).toBe(200)
            expect(live.body.title).toBe('Live post')
            expect(draft.statusCode).toBe(404)
        })
    })
})
