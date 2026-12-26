import createHttpError from 'http-errors'

/** Part of a change: the version the client started from. */
export interface ExpectedVersion {
    /** `updatedAt` of the copy that was edited; leave out to skip the check. */
    expectedUpdatedAt?: Date
}

/** Throws 409 if the stored row is not the version the client started from. */
export const assertExpectedVersion = (
    stored: { updatedAt: Date },
    expected: Date | undefined,
) => {
    if (!expected) return
    if (stored.updatedAt.getTime() === expected.getTime()) return
    throw createHttpError(409, 'This changed elsewhere since you opened it.')
}
