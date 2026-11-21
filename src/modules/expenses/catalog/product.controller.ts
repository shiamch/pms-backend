import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import {
    CreateProductInput,
    ListProductsQuery,
    ProductService,
    UpdateProductInput,
} from './product.service'

export class ProductController {
    constructor(
        private readonly productService: ProductService,
        private readonly logger: Logger,
    ) {}

    /** GET / - paginated products, filterable by name, category and `isActive`. */
    list = async (req: Request, res: Response) => {
        res.json(
            await this.productService.list(matchedData<ListProductsQuery>(req)),
        )
    }

    /** GET /:id - one product with its category. */
    getById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const product = await this.productService.findById(id)
        if (!product) {
            throw createHttpError(404, 'Product not found')
        }
        res.json(product)
    }

    /** POST / - creates a product. */
    create = async (req: Request, res: Response) => {
        const product = await this.productService.create(
            matchedData<CreateProductInput>(req),
        )
        this.logger.info('Product created', { id: product.id })
        res.status(201).json(product)
    }

    /** PATCH /:id - updates a product. */
    update = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<
            UpdateProductInput & { id: number }
        >(req)
        const product = await this.productService.update(id, input)
        if (!product) {
            throw createHttpError(404, 'Product not found')
        }
        this.logger.info('Product updated', { id })
        res.json(product)
    }

    /** DELETE /:id - deletes an unused product. */
    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.productService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Product not found')
        }
        this.logger.info('Product deleted', { id })
        res.status(204).send()
    }
}
