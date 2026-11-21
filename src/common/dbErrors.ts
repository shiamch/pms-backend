import { HttpError } from 'http-errors'
import { QueryFailedError } from 'typeorm'

/** Returns the Postgres error code of a failed query, if there is one. */
const pgErrorCode = (err: unknown): string | undefined => {
    if (!(err instanceof QueryFailedError)) return undefined
    return (err.driverError as { code?: string } | undefined)?.code
}

/** True when a query failed because it broke a UNIQUE constraint. */
export const isUniqueViolation = (err: unknown) => pgErrorCode(err) === '23505'

/**
 * True when a query failed because of a FOREIGN KEY constraint: inserting a
 * missing parent (23503), or deleting a row others still point to. Postgres
 * reports the delete case as 23001 for ON DELETE RESTRICT, 23503 for NO ACTION.
 */
export const isForeignKeyViolation = (err: unknown) => {
    const code = pgErrorCode(err)
    return code === '23503' || code === '23001'
}

/**
 * Awaits a database write and replaces known constraint errors with the
 * HTTP errors given in `map`. Any other error is re-thrown unchanged.
 */
export const translateDbErrors = async <T>(
    write: Promise<T>,
    map: { unique?: HttpError; foreignKey?: HttpError },
): Promise<T> => {
    try {
        return await write
    } catch (err) {
        if (map.unique && isUniqueViolation(err)) throw map.unique
        if (map.foreignKey && isForeignKeyViolation(err)) throw map.foreignKey
        throw err
    }
}
