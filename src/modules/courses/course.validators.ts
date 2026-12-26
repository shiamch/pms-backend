import { checkSchema, ParamSchema } from 'express-validator'
import { SLUG_PATTERN } from '../../common/slugify'
import { paginationFields } from '../../common/validators'
import { PublishStatus } from './course.entity'

const STATUSES = Object.values(PublishStatus)

const statusField: ParamSchema = {
    optional: true,
    isIn: {
        options: [STATUSES],
        errorMessage: `Status must be one of: ${STATUSES.join(', ')}`,
    },
}

const titleRules: ParamSchema = {
    isString: { errorMessage: 'Title is required' },
    trim: true,
    notEmpty: { errorMessage: 'Title is required' },
    isLength: {
        options: { max: 200 },
        errorMessage: 'Title must be at most 200 characters',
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

const descriptionField: ParamSchema = {
    optional: { options: { values: 'null' } },
    isString: { errorMessage: 'Description must be text' },
}

const coverImageUrlField: ParamSchema = {
    optional: { options: { values: 'null' } },
    isString: true,
    trim: true,
    isURL: {
        options: { protocols: ['https'], require_protocol: true },
        errorMessage: 'Cover image must be an https URL',
    },
}

const optionalFields = {
    slug: slugField,
    excerpt: excerptField,
    description: descriptionField,
    coverImageUrl: coverImageUrlField,
    status: statusField,
}

/** Query of both course lists. */
export const listCoursesValidator = checkSchema(
    {
        ...paginationFields,
        q: { optional: true, isString: true, trim: true },
        status: statusField,
    },
    ['query'],
)

/** Body of a new course. */
export const createCourseValidator = checkSchema(
    { title: titleRules, ...optionalFields },
    ['body'],
)

/** Body of a course change; every field may be left out. */
export const updateCourseValidator = checkSchema(
    { title: { optional: true, ...titleRules }, ...optionalFields },
    ['body'],
)
