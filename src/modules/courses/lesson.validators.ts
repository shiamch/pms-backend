import { checkSchema, ParamSchema } from 'express-validator'
import {
    expectedUpdatedAtField,
    slugField,
    statusField,
    titleRules,
} from '../../common/validators'
import { PublishStatus } from './course.entity'
import { parseYoutubeId } from './youtube'

const contentRules: ParamSchema = {
    isString: { errorMessage: 'Content is required' },
}

const youtubeUrlField: ParamSchema = {
    optional: { options: { values: 'null' } },
    custom: {
        options: (value: unknown) =>
            typeof value === 'string' && parseYoutubeId(value) !== null,
        errorMessage: 'Enter a YouTube video URL',
    },
}

const optionalFields = {
    slug: slugField,
    youtubeUrl: youtubeUrlField,
    status: statusField(Object.values(PublishStatus)),
}

/** Body of a new lesson. */
export const createLessonValidator = checkSchema(
    { title: titleRules, content: contentRules, ...optionalFields },
    ['body'],
)

/** Body of a lesson change; every field may be left out. */
export const updateLessonValidator = checkSchema(
    {
        title: { optional: true, ...titleRules },
        content: { optional: true, ...contentRules },
        ...optionalFields,
        expectedUpdatedAt: expectedUpdatedAtField,
    },
    ['body'],
)
