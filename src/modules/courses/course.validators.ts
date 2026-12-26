import { checkSchema, ParamSchema } from 'express-validator'
import {
    excerptField,
    expectedUpdatedAtField,
    paginationFields,
    slugField,
    statusField,
    titleRules,
} from '../../common/validators'
import { PublishStatus } from './course.entity'

const status = statusField(Object.values(PublishStatus))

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
    status,
}

/** Query of both course lists. */
export const listCoursesValidator = checkSchema(
    {
        ...paginationFields,
        q: { optional: true, isString: true, trim: true },
        status,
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
    {
        title: { optional: true, ...titleRules },
        ...optionalFields,
        expectedUpdatedAt: expectedUpdatedAtField,
    },
    ['body'],
)
