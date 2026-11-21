import { ParamSchema } from 'express-validator'
import { DATE_PATTERN, MONTH_PATTERN } from './month'

/** Optional field that also accepts an explicit `null` (to clear it). */
export const nullable = {
    optional: { options: { values: 'null' as const } },
}

/** Optional real calendar date as `YYYY-MM-DD` (rejects 2026-02-30). */
export const spentOnField: ParamSchema = {
    optional: true,
    matches: {
        options: DATE_PATTERN,
        errorMessage: 'spentOn must be a date like 2026-11-21',
    },
    isISO8601: {
        options: { strict: true, strictSeparator: true },
        errorMessage: 'spentOn must be a real date',
    },
}

/** Optional, nullable, trimmed note with a max length. */
export const noteField = (max: number): ParamSchema => ({
    ...nullable,
    isString: true,
    trim: true,
    isLength: {
        options: { max },
        errorMessage: `Note must be at most ${max} characters`,
    },
})

/** A month as `YYYY-MM`. Required unless `optional` is true. */
export const monthField = (optional: boolean): ParamSchema => ({
    ...(optional ? { optional: true } : {}),
    matches: {
        options: MONTH_PATTERN,
        errorMessage: 'month must look like 2026-11',
    },
})

/** Optional boolean that also accepts "true"/"false" from a query string. */
export const isActiveField: ParamSchema = {
    optional: true,
    isBoolean: { errorMessage: 'isActive must be true or false' },
    toBoolean: { options: [true] },
}

/** A positive whole amount of poisha (৳125.50 = 12550). */
export const amountField = (name: string): ParamSchema => ({
    isInt: {
        options: { min: 1, max: 2_000_000_000 },
        errorMessage: `${name} must be a positive whole number of poisha`,
    },
    toInt: true,
})
