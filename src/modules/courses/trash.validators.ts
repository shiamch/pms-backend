import { checkSchema } from 'express-validator'
import { paginationFields } from '../../common/validators'
import { TRASH_TYPES } from './trash.service'

/** Query of the trash list. */
export const listTrashValidator = checkSchema(paginationFields, ['query'])

/** The `:type` route param. */
export const trashTypeValidator = checkSchema(
    {
        type: {
            isIn: {
                options: [[...TRASH_TYPES]],
                errorMessage: `Type must be one of: ${TRASH_TYPES.join(', ')}`,
            },
        },
    },
    ['params'],
)
