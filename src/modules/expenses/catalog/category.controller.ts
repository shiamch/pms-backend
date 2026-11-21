import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import {
    CategoryService,
    CreateCategoryInput,
    UpdateCategoryInput,
} from './category.service'

export class CategoryController {
    constructor(
        private readonly categoryService: CategoryService,
        private readonly logger: Logger,
    ) {}

    /** GET / - every category, optionally filtered by `isActive`. */
    list = async (req: Request, res: Response) => {
        const { isActive } = matchedData<{ isActive?: boolean }>(req)
        res.json(await this.categoryService.list(isActive))
    }

    /** POST / - creates a category. */
    create = async (req: Request, res: Response) => {
        const category = await this.categoryService.create(
            matchedData<CreateCategoryInput>(req),
        )
        this.logger.info('Expense category created', { id: category.id })
        res.status(201).json(category)
    }

    /** PATCH /:id - renames or (de)activates a category. */
    update = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            UpdateCategoryInput & { id: number }
        >(req)
        const category = await this.categoryService.update(id, input)
        if (!category) {
            throw createHttpError(404, 'Category not found')
        }
        this.logger.info('Expense category updated', { id })
        res.json(category)
    }

    /** DELETE /:id - deletes an unused category. */
    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.categoryService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Category not found')
        }
        this.logger.info('Expense category deleted', { id })
        res.status(204).send()
    }
}
