import { checkSchema } from 'express-validator'
import { amountField, monthField, noteField } from '../shared/fields'

/** `?month=` of the budget read. Defaults to the current month in the controller. */
export const getBudgetValidator = checkSchema({ month: monthField(true) }, [
    'query',
])

/** `:month` route param of the write routes. */
export const budgetMonthParamValidator = checkSchema(
    { month: monthField(false) },
    ['params'],
)

export const replaceBudgetValidator = checkSchema(
    {
        items: {
            isArray: {
                // An empty list is allowed: it clears the month.
                options: { max: 200 },
                errorMessage: 'items must be a list',
            },
            custom: {
                options: (items: { categoryId?: unknown }[]) => {
                    const ids = items.map((item) => Number(item?.categoryId))
                    return new Set(ids).size === ids.length
                },
                errorMessage: 'Each category can appear only once',
            },
        },
        'items.*.categoryId': {
            isInt: { options: { min: 1 }, errorMessage: 'Invalid categoryId' },
            toInt: true,
        },
        'items.*.amount': amountField('amount'),
        'items.*.note': noteField(200),
    },
    ['body'],
)
