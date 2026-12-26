import { checkSchema } from 'express-validator'
import { BULK_ACTIONS } from './lesson-bulk.service'
import { idRules } from './outline.validators'

/** Body of a bulk action. */
export const bulkValidator = checkSchema(
    {
        action: {
            isIn: {
                options: [[...BULK_ACTIONS]],
                errorMessage: `Action must be one of: ${BULK_ACTIONS.join(', ')}`,
            },
        },
        lessonIds: {
            isArray: {
                options: { min: 1, max: 500 },
                errorMessage: 'Choose between 1 and 500 lessons',
            },
        },
        'lessonIds.*': idRules,
    },
    ['body'],
)
