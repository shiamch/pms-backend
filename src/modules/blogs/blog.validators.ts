import { checkSchema, ParamSchema } from 'express-validator'
import { BlogStatus } from './blog.entity'
import { SLUG_PATTERN } from './slugify'

const STATUSES = Object.values(BlogStatus)

/**
 * Sanitizer that turns a query value into a positive integer,
 * falling back to `fallback` and capping at `max`.
 */
const toPositiveInt = (fallback: number, max: number): ParamSchema => ({
    customSanitizer: {
        options: (value: unknown) => {
            const n = Number(value)
            if (!Number.isInteger(n) || n < 1) return fallback
            return Math.min(n, max)
        },
    },
})

const statusField: ParamSchema = {
    optional: true,
    isIn: {
        options: [STATUSES],
        errorMessage: `Status must be one of: ${STATUSES.join(', ')}`,
    },
}

const slugField: ParamSchema = {
    optional: true,
    trim: true,
    toLowerCase: true,
    matches: {
        options: SLUG_PATTERN,
        errorMessage: 'Slug may contain only letters, numbers and dashes',
    },
    isLength: { options: { max: 200 } },
}

const excerptField: ParamSchema = {
    optional: { options: { values: 'null' } },
    isString: true,
    trim: true,
    isLength: {
        options: { max: 500 },
        errorMessage: 'Excerpt must be at most 500 characters',
    },
}

export const listBlogsValidator = checkSchema(
    {
        currentPage: toPositiveInt(1, 100000),
        perPage: toPositiveInt(10, 100),
        q: { optional: true, isString: true, trim: true },
        status: statusField,
    },
    ['query'],
)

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

export const createBlogValidator = checkSchema(
    {
        title: {
            isString: { errorMessage: 'Title is required' },
            trim: true,
            notEmpty: { errorMessage: 'Title is required' },
            isLength: {
                options: { max: 200 },
                errorMessage: 'Title must be at most 200 characters',
            },
        },
        content: {
            isString: { errorMessage: 'Content is required' },
            notEmpty: { errorMessage: 'Content is required' },
        },
        slug: slugField,
        excerpt: excerptField,
        status: statusField,
    },
    ['body'],
)

export const updateBlogValidator = checkSchema(
    {
        title: {
            optional: true,
            isString: true,
            trim: true,
            notEmpty: { errorMessage: 'Title can not be empty' },
            isLength: { options: { max: 200 } },
        },
        content: {
            optional: true,
            isString: true,
            notEmpty: { errorMessage: 'Content can not be empty' },
        },
        slug: slugField,
        excerpt: excerptField,
        status: statusField,
    },
    ['body'],
)
