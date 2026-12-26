import { Brackets, Not, Repository } from 'typeorm'
import { Blog, BlogStatus } from './blog.entity'
import { uniqueSlug } from '../../common/uniqueSlug'
import { Paginated, PaginationQuery } from '../../common/types'

export interface CreateBlogInput {
    title: string
    content: string
    slug?: string
    excerpt?: string | null
    status?: BlogStatus
}

export type UpdateBlogInput = Partial<CreateBlogInput>

export interface ListBlogsQuery extends PaginationQuery {
    q?: string
    status?: BlogStatus
}

export class BlogService {
    constructor(private readonly blogRepository: Repository<Blog>) {}

    /** Returns a slug based on `source` that no other post uses. */
    private uniqueSlug = (source: string, excludeId?: number) =>
        uniqueSlug(source, 'post', (slug) =>
            this.blogRepository.exists({
                where: {
                    slug,
                    ...(excludeId ? { id: Not(excludeId) } : {}),
                },
            }),
        )

    create = async (input: CreateBlogInput) => {
        const status = input.status ?? BlogStatus.DRAFT
        const blog = this.blogRepository.create({
            title: input.title,
            content: input.content,
            excerpt: input.excerpt ?? null,
            status,
            slug: await this.uniqueSlug(input.slug ?? input.title),
            publishedAt: status === BlogStatus.PUBLISHED ? new Date() : null,
        })
        return this.blogRepository.save(blog)
    }

    /** Updates a post. Returns null if it does not exist. */
    update = async (id: number, input: UpdateBlogInput) => {
        const blog = await this.blogRepository.findOneBy({ id })
        if (!blog) {
            return null
        }

        if (input.slug !== undefined && input.slug !== blog.slug) {
            blog.slug = await this.uniqueSlug(input.slug, id)
        }
        if (input.title !== undefined) blog.title = input.title
        if (input.content !== undefined) blog.content = input.content
        if (input.excerpt !== undefined) blog.excerpt = input.excerpt
        if (input.status !== undefined) blog.status = input.status
        if (blog.status === BlogStatus.PUBLISHED && !blog.publishedAt) {
            blog.publishedAt = new Date()
        }

        return this.blogRepository.save(blog)
    }

    list = async ({
        currentPage,
        perPage,
        q,
        status,
    }: ListBlogsQuery): Promise<Paginated<Blog>> => {
        const query = this.blogRepository.createQueryBuilder('blog')

        if (status) {
            query.andWhere('blog.status = :status', { status })
        }
        if (q) {
            query.andWhere(
                new Brackets((qb) => {
                    qb.where('blog.title ILIKE :q', { q: `%${q}%` }).orWhere(
                        'blog.excerpt ILIKE :q',
                        { q: `%${q}%` },
                    )
                }),
            )
        }

        const [data, total] = await query
            .orderBy(
                status === BlogStatus.PUBLISHED
                    ? 'blog.publishedAt'
                    : 'blog.createdAt',
                'DESC',
            )
            .addOrderBy('blog.id', 'DESC')
            .skip((currentPage - 1) * perPage)
            .take(perPage)
            .getManyAndCount()

        return { data, total, currentPage, perPage }
    }

    findById = (id: number) => this.blogRepository.findOneBy({ id })

    findPublishedBySlug = (slug: string) =>
        this.blogRepository.findOneBy({ slug, status: BlogStatus.PUBLISHED })

    /** Deletes a post. Returns true if a row was deleted. */
    delete = async (id: number) => {
        const result = await this.blogRepository.delete({ id })
        return (result.affected ?? 0) > 0
    }
}
