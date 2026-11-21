import { checkSchema, ParamSchema } from 'express-validator'
import { paginationFields } from '../../../common/validators'
import { isActiveField } from '../shared/fields'
import { UNITS } from '../shared/units'

/** Required (or, with `optional`, optional) trimmed name with a max length. */
const nameField = (max: number, optional = false): ParamSchema => ({
    ...(optional ? { optional: true } : {}),
    isString: { errorMessage: 'Name is required' },
    trim: true,
    notEmpty: { errorMessage: 'Name is required' },
    isLength: {
        options: { max },
        errorMessage: `Name must be at most ${max} characters`,
    },
})

const categoryIdField = (optional: boolean): ParamSchema => ({
    ...(optional ? { optional: true } : {}),
    isInt: { options: { min: 1 }, errorMessage: 'Invalid categoryId' },
    toInt: true,
})

const defaultUnitField: ParamSchema = {
    optional: { options: { values: 'null' } },
    isIn: {
        options: [UNITS],
        errorMessage: `Unit must be one of: ${UNITS.join(', ')}`,
    },
}

export const listCategoriesValidator = checkSchema(
    { isActive: isActiveField },
    ['query'],
)

export const createCategoryValidator = checkSchema(
    { name: nameField(50), isActive: isActiveField },
    ['body'],
)

export const updateCategoryValidator = checkSchema(
    { name: nameField(50, true), isActive: isActiveField },
    ['body'],
)

export const listProductsValidator = checkSchema(
    {
        ...paginationFields,
        q: { optional: true, isString: true, trim: true },
        categoryId: categoryIdField(true),
        isActive: isActiveField,
    },
    ['query'],
)

export const createProductValidator = checkSchema(
    {
        name: nameField(100),
        categoryId: categoryIdField(false),
        defaultUnit: defaultUnitField,
        isActive: isActiveField,
    },
    ['body'],
)

export const updateProductValidator = checkSchema(
    {
        name: nameField(100, true),
        categoryId: categoryIdField(true),
        defaultUnit: defaultUnitField,
        isActive: isActiveField,
    },
    ['body'],
)
