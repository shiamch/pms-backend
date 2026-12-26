import { checkSchema, ParamSchema } from 'express-validator'
import { paginationFields } from '../../common/validators'
import { BlogStatus } from './blog.entity'
import { SLUG_PATTERN } from '../../common/slugify'

const STATUSES = Object.values(BlogStatus)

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
        ...paginationFields,
        q: { optional: true, isString: true, trim: true },
        status: statusField,
    },
    ['query'],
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
