import { checkSchema } from 'express-validator'
import {
    excerptField,
    paginationFields,
    slugField,
    statusField,
    titleRules,
} from '../../common/validators'
import { BlogStatus } from './blog.entity'

const status = statusField(Object.values(BlogStatus))

export const listBlogsValidator = checkSchema(
    {
        ...paginationFields,
        q: { optional: true, isString: true, trim: true },
        status,
    },
    ['query'],
)

export const createBlogValidator = checkSchema(
    {
        title: titleRules,
        content: {
            isString: { errorMessage: 'Content is required' },
            notEmpty: { errorMessage: 'Content is required' },
        },
        slug: slugField,
        excerpt: excerptField,
        status,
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
        status,
    },
    ['body'],
)
