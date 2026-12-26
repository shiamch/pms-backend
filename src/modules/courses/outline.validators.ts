import { checkSchema, ParamSchema } from 'express-validator'
import { titleRules } from '../../common/validators'

/** One id inside a request body. */
export const idRules: ParamSchema = {
    isInt: { options: { min: 1 }, errorMessage: 'Invalid id' },
    toInt: true,
}

/** Body of a new or renamed section. */
export const sectionValidator = checkSchema({ title: titleRules }, ['body'])

/** Body of the outline: every section with its lesson ids, in order. */
export const saveOutlineValidator = checkSchema(
    {
        sections: { isArray: { errorMessage: 'Sections must be a list' } },
        'sections.*.id': idRules,
        'sections.*.lessonIds': {
            isArray: { errorMessage: 'Lesson ids must be a list' },
        },
        'sections.*.lessonIds.*': idRules,
    },
    ['body'],
)
