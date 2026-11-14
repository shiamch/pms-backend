import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import { BlogStatus } from './blog.entity'
import {
    BlogService,
    CreateBlogInput,
    ListBlogsQuery,
    UpdateBlogInput,
} from './blog.service'

export class BlogController {
    constructor(
        private readonly blogService: BlogService,
        private readonly logger: Logger,
    ) {}

    // ----- Public (visitors): only published posts -----

    publicList = async (req: Request, res: Response) => {
        const query = matchedData<ListBlogsQuery>(req)
        res.json(
            await this.blogService.list({
                ...query,
                status: BlogStatus.PUBLISHED,
            }),
        )
    }

    publicGetBySlug = async (req: Request, res: Response) => {
        const blog = await this.blogService.findPublishedBySlug(
            String(req.params.slug),
        )
        if (!blog) {
            throw createHttpError(404, 'Blog not found')
        }
        res.json(blog)
    }

    // ----- Admin (owner): every post, any status -----

    adminList = async (req: Request, res: Response) => {
        res.json(await this.blogService.list(matchedData<ListBlogsQuery>(req)))
    }

    adminGetById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const blog = await this.blogService.findById(id)
        if (!blog) {
            throw createHttpError(404, 'Blog not found')
        }
        res.json(blog)
    }

    create = async (req: Request, res: Response) => {
        const blog = await this.blogService.create(
            matchedData<CreateBlogInput>(req),
        )
        this.logger.info('Blog created', { id: blog.id })
        res.status(201).json(blog)
    }

    update = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<UpdateBlogInput & { id: number }>(
            req,
        )
        const blog = await this.blogService.update(id, input)
        if (!blog) {
            throw createHttpError(404, 'Blog not found')
        }
        this.logger.info('Blog updated', { id })
        res.json(blog)
    }

    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.blogService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Blog not found')
        }
        this.logger.info('Blog deleted', { id })
        res.status(204).send()
    }
}
