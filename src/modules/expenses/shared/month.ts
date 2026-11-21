import { Config } from '../../../config'

/** A month written as `YYYY-MM`, e.g. `2026-11`. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

/** A calendar date written as `YYYY-MM-DD`. */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * Today's date as `YYYY-MM-DD` in the app time zone (not the server's).
 * At 02:00 on 1 Dec in Dhaka the server may still be on 30 Nov UTC.
 */
export const todayInAppTz = (now: Date = new Date()): string =>
    // en-CA formats dates as YYYY-MM-DD.
    new Intl.DateTimeFormat('en-CA', {
        timeZone: Config.APP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now)

/** The current month as `YYYY-MM` in the app time zone. */
export const currentMonth = (now: Date = new Date()): string =>
    todayInAppTz(now).slice(0, 7)

/**
 * Stores a `YYYY-MM` month in a DATE column as its first day (`YYYY-MM-01`)
 * and reads it back as `YYYY-MM`, so the API only ever sees `YYYY-MM`.
 */
export const monthColumnTransformer = {
    to: (value: string | null | undefined) =>
        typeof value === 'string' && MONTH_PATTERN.test(value)
            ? `${value}-01`
            : value,
    from: (value: string | null) => (value === null ? null : value.slice(0, 7)),
}

/**
 * Date range of a `YYYY-MM` month as `[start, end)`: the first day of the
 * month and the first day of the next one. Compare with `>= start AND < end`.
 */
export const monthRange = (month: string) => {
    const [year, mon] = month.split('-').map(Number) as [number, number]
    const nextYear = mon === 12 ? year + 1 : year
    const nextMon = mon === 12 ? 1 : mon + 1
    return {
        start: `${month}-01`,
        end: `${nextYear}-${String(nextMon).padStart(2, '0')}-01`,
    }
}

/** The month before a `YYYY-MM` month, e.g. `2027-01` -> `2026-12`. */
export const previousMonth = (month: string) => {
    const [year, mon] = month.split('-').map(Number) as [number, number]
    const prevYear = mon === 1 ? year - 1 : year
    const prevMon = mon === 1 ? 12 : mon - 1
    return `${prevYear}-${String(prevMon).padStart(2, '0')}`
}

/** Number of days in a `YYYY-MM` month (28-31). */
export const daysInMonth = (month: string) => {
    const [year, mon] = month.split('-').map(Number) as [number, number]
    // Day 0 of the next month is the last day of this one.
    return new Date(Date.UTC(year, mon, 0)).getUTCDate()
}

/** Every date of a `YYYY-MM` month as `YYYY-MM-DD`, in order. */
export const datesOfMonth = (month: string) =>
    Array.from(
        { length: daysInMonth(month) },
        (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
    )

/**
 * The Saturday that starts the week of a `YYYY-MM-DD` date
 * (weeks run Saturday to Friday, as in Bangladesh).
 */
export const weekStartSaturday = (date: string) => {
    const day = new Date(`${date}T00:00:00Z`)
    // getUTCDay: Sunday 0 ... Saturday 6, so Saturday -> 0 days back, Sunday -> 1.
    const daysBack = (day.getUTCDay() + 1) % 7
    day.setUTCDate(day.getUTCDate() - daysBack)
    return day.toISOString().slice(0, 10)
}
