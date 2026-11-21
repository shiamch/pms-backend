import createHttpError from 'http-errors'
import { Repository } from 'typeorm'
import { translateDbErrors } from '../../../common/dbErrors'
import { ExpenseCategory } from './expense-category.entity'

export interface CreateCategoryInput {
    name: string
    isActive?: boolean
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>

const duplicateName = () =>
    createHttpError(409, 'A category with this name already exists')

export class CategoryService {
    constructor(
        private readonly categoryRepository: Repository<ExpenseCategory>,
    ) {}

    /** Lists every category by name. The list is small, so there is no pagination. */
    list = (isActive?: boolean) =>
        this.categoryRepository.find({
            where: isActive === undefined ? {} : { isActive },
            order: { name: 'ASC' },
        })

    /** Creates a category. Throws 409 if the name is taken. */
    create = (input: CreateCategoryInput) =>
        translateDbErrors(
            this.categoryRepository.save(this.categoryRepository.create(input)),
            { unique: duplicateName() },
        )

    /** Updates a category. Returns null if it does not exist, throws 409 if the name is taken. */
    update = async (id: number, input: UpdateCategoryInput) => {
        const category = await this.categoryRepository.findOneBy({ id })
        if (!category) return null

        Object.assign(category, input)
        return translateDbErrors(this.categoryRepository.save(category), {
            unique: duplicateName(),
        })
    }

    /**
     * Deletes a category. Returns true if a row was deleted.
     * Throws 409 while other rows (products, budgets) still use it.
     */
    delete = async (id: number) => {
        const result = await translateDbErrors(
            this.categoryRepository.delete({ id }),
            {
                foreignKey: createHttpError(
                    409,
                    'This category is in use. Deactivate it instead of deleting.',
                ),
            },
        )
        return (result.affected ?? 0) > 0
    }
}
