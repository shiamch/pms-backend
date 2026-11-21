import createHttpError from 'http-errors'
import { ILike, Repository } from 'typeorm'
import { translateDbErrors } from '../../../common/dbErrors'
import { Paginated, PaginationQuery } from '../../../common/types'
import { type Unit } from '../shared/units'
import { Product } from './product.entity'

export interface CreateProductInput {
    name: string
    categoryId: number
    defaultUnit?: Unit | null
    isActive?: boolean
}

export type UpdateProductInput = Partial<CreateProductInput>

export interface ListProductsQuery extends PaginationQuery {
    q?: string
    categoryId?: number
    isActive?: boolean
}

/** Errors for a failed product write: a taken name or a missing category. */
const writeErrors = () => ({
    unique: createHttpError(409, 'A product with this name already exists'),
    foreignKey: createHttpError(400, 'Category not found'),
})

export class ProductService {
    constructor(private readonly productRepository: Repository<Product>) {}

    /** Lists products by name with their category. `q` matches part of the name (autocomplete). */
    list = async ({
        currentPage,
        perPage,
        q,
        categoryId,
        isActive,
    }: ListProductsQuery): Promise<Paginated<Product>> => {
        const [data, total] = await this.productRepository.findAndCount({
            where: {
                ...(q ? { name: ILike(`%${q}%`) } : {}),
                ...(categoryId ? { categoryId } : {}),
                ...(isActive === undefined ? {} : { isActive }),
            },
            relations: { category: true },
            order: { name: 'ASC', id: 'ASC' },
            skip: (currentPage - 1) * perPage,
            take: perPage,
        })
        return { data, total, currentPage, perPage }
    }

    /** Finds one product with its category, or null. */
    findById = (id: number) =>
        this.productRepository.findOne({
            where: { id },
            relations: { category: true },
        })

    /** Creates a product. Throws 409 for a taken name and 400 for an unknown category. */
    create = (input: CreateProductInput) =>
        translateDbErrors(
            this.productRepository.save(this.productRepository.create(input)),
            writeErrors(),
        )

    /** Updates a product. Returns null if it does not exist. */
    update = async (id: number, input: UpdateProductInput) => {
        const product = await this.productRepository.findOneBy({ id })
        if (!product) return null

        Object.assign(product, input)
        return translateDbErrors(
            this.productRepository.save(product),
            writeErrors(),
        )
    }

    /**
     * Deletes a product. Returns true if a row was deleted.
     * Throws 409 while expenses or recurring expenses still use it.
     */
    delete = async (id: number) => {
        const result = await translateDbErrors(
            this.productRepository.delete({ id }),
            {
                foreignKey: createHttpError(
                    409,
                    'This product is in use. Deactivate it instead of deleting.',
                ),
            },
        )
        return (result.affected ?? 0) > 0
    }
}
