import { checkSchema, ParamSchema } from 'express-validator'
import {
    amountField,
    isActiveField,
    monthField,
    noteField,
    spentOnField,
} from '../shared/fields'

const productIdField = (optional: boolean): ParamSchema => ({
    ...(optional ? { optional: true } : {}),
    isInt: { options: { min: 1 }, errorMessage: 'Invalid productId' },
    toInt: true,
})

const dueDayField = (optional: boolean): ParamSchema => ({
    ...(optional ? { optional: true } : {}),
    isInt: {
        options: { min: 1, max: 31 },
        errorMessage: 'dueDay must be a day of the month (1-31)',
    },
    toInt: true,
})

export const listRecurringValidator = checkSchema({ isActive: isActiveField }, [
    'query',
])

export const createRecurringValidator = checkSchema(
    {
        productId: productIdField(false),
        dueDay: dueDayField(false),
        isActive: isActiveField,
        note: noteField(200),
    },
    ['body'],
)

export const updateRecurringValidator = checkSchema(
    {
        productId: productIdField(true),
        dueDay: dueDayField(true),
        isActive: isActiveField,
        note: noteField(200),
    },
    ['body'],
)

export const payRecurringValidator = checkSchema(
    {
        month: monthField(true),
        spentOn: spentOnField,
        lineTotal: amountField('lineTotal'),
        note: noteField(300),
    },
    ['body'],
)

export const skipRecurringValidator = checkSchema(
    { month: monthField(true), note: noteField(200) },
    ['body'],
)

/** `:month` route param of the occurrence routes. */
export const monthParamValidator = checkSchema({ month: monthField(false) }, [
    'params',
])
