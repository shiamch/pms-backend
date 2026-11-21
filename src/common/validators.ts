import { checkSchema, ParamSchema } from 'express-validator'

/**
 * Sanitizer that turns a query value into a positive integer,
 * falling back to `fallback` and capping at `max`.
 */
export const toPositiveInt = (fallback: number, max: number): ParamSchema => ({
    customSanitizer: {
        options: (value: unknown) => {
            const n = Number(value)
            if (!Number.isInteger(n) || n < 1) return fallback
            return Math.min(n, max)
        },
    },
})

/** Pagination query fields shared by every list endpoint. */
export const paginationFields = {
    currentPage: toPositiveInt(1, 100000),
    perPage: toPositiveInt(10, 100),
}

/** Validates and converts the `:id` route param to a positive integer. */
export const idParamValidator = checkSchema(
    {
        id: {
            isInt: { options: { min: 1 } },
            toInt: true,
            errorMessage: 'Invalid id',
        },
    },
    ['params'],
)
