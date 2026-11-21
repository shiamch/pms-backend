import { checkSchema, Schema } from 'express-validator'
import { paginationFields } from '../../../common/validators'
import {
    amountField,
    monthField,
    noteField,
    nullable,
    spentOnField,
} from '../shared/fields'
import { UNITS } from '../shared/units'

/** Rules for every line in `items`. `withId` allows `items.*.id` (update only). */
const itemFields = (withId: boolean): Schema => ({
    items: {
        isArray: {
            options: { min: 1, max: 100 },
            errorMessage: 'items must be a list of 1 to 100 lines',
        },
    },
    ...(withId
        ? {
              'items.*.id': {
                  optional: true,
                  isInt: {
                      options: { min: 1 },
                      errorMessage: 'Invalid item id',
                  },
                  toInt: true,
              },
          }
        : {}),
    'items.*.productId': {
        isInt: { options: { min: 1 }, errorMessage: 'Invalid productId' },
        toInt: true,
    },
    'items.*.quantity': {
        optional: true,
        isFloat: {
            options: { gt: 0, lt: 10_000_000 },
            errorMessage: 'Quantity must be greater than 0',
        },
        isDecimal: {
            options: { decimal_digits: '0,3' },
            errorMessage: 'Quantity can have at most 3 decimals',
        },
        toFloat: true,
    },
    'items.*.unit': {
        ...nullable,
        isIn: {
            options: [UNITS],
            errorMessage: `Unit must be one of: ${UNITS.join(', ')}`,
        },
    },
    // Money is an integer amount of poisha (৳125.50 = 12550).
    'items.*.unitPrice': {
        ...nullable,
        isInt: {
            options: { min: 0 },
            errorMessage: 'unitPrice must be a whole number of poisha',
        },
        toInt: true,
    },
    'items.*.lineTotal': amountField('lineTotal'),
    'items.*.note': noteField(200),
})

export const listExpensesValidator = checkSchema(
    {
        ...paginationFields,
        month: monthField(true),
    },
    ['query'],
)

export const createExpenseValidator = checkSchema(
    { spentOn: spentOnField, note: noteField(300), ...itemFields(false) },
    ['body'],
)

export const updateExpenseValidator = checkSchema(
    {
        spentOn: spentOnField,
        note: noteField(300),
        ...itemFields(true),
        items: { optional: true, ...itemFields(true).items },
    },
    ['body'],
)
