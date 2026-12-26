import { checkSchema, ParamSchema } from 'express-validator'
import { SLUG_PATTERN } from './slugify'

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

/** Optional `status` field limited to `statuses`. */
export const statusField = (statuses: string[]): ParamSchema => ({
    optional: true,
    isIn: {
        options: [statuses],
        errorMessage: `Status must be one of: ${statuses.join(', ')}`,
    },
})

/** A required title of at most 200 characters. */
export const titleRules: ParamSchema = {
    isString: { errorMessage: 'Title is required' },
    trim: true,
    notEmpty: { errorMessage: 'Title is required' },
    isLength: {
        options: { max: 200 },
        errorMessage: 'Title must be at most 200 characters',
    },
}

/** Optional custom slug, lowercased. */
export const slugField: ParamSchema = {
    optional: true,
    trim: true,
    toLowerCase: true,
    matches: {
        options: SLUG_PATTERN,
        errorMessage: 'Slug may contain only letters, numbers and dashes',
    },
    isLength: { options: { max: 200 } },
}

const ISO_DATE =
    /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/

const isIsoDate = (value: unknown) =>
    typeof value === 'string' &&
    ISO_DATE.test(value) &&
    !Number.isNaN(Date.parse(value))

/** Optional ISO date of the version a change started from, as a Date. */
export const expectedUpdatedAtField: ParamSchema = {
    optional: true,
    custom: {
        options: isIsoDate,
        errorMessage: 'Expected version must be an ISO date',
    },
    customSanitizer: { options: (value: string) => new Date(value) },
}

/** Optional excerpt; `null` is accepted. */
export const excerptField: ParamSchema = {
    optional: { options: { values: 'null' } },
    isString: true,
    trim: true,
    isLength: {
        options: { max: 500 },
        errorMessage: 'Excerpt must be at most 500 characters',
    },
}
