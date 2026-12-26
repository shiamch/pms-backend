import { checkSchema } from 'express-validator'

/** Largest value of a Postgres `integer` column. */
const MAX_ID = 2147483647

/** Validates and converts the `:id` route param of a lesson. */
export const lessonIdValidator = checkSchema(
    {
        id: {
            isInt: { options: { min: 1, max: MAX_ID } },
            toInt: true,
            errorMessage: 'Invalid id',
        },
    },
    ['params'],
)
