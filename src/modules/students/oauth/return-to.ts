import path from 'node:path'

const FALLBACK = '/courses'
/** Only used to parse paths; never requested. */
const BASE_URL = 'http://site.invalid'
/** Longer values would not fit in the sign-in cookie (4096 bytes). */
const MAX_BYTES = 2500

/** Backslashes act like `/` in browsers, and control characters are dropped. */
const UNSAFE_CHARACTERS = /[\\\p{Cc}]/u
const ONE_LEADING_SLASH = /^\/(?!\/)/
const ADMIN_PATH = /^\/admin(\/|$)/i

const isSitePath = (value: string) =>
    ONE_LEADING_SLASH.test(value) && !UNSAFE_CHARACTERS.test(value)

/** The path as the site sees it: decoded, without dots. Null if malformed. */
const decodedPath = (value: string): string | null => {
    try {
        return decodeURIComponent(new URL(value, BASE_URL).pathname)
    } catch {
        return null
    }
}

const isSafe = (value: string) => {
    if (Buffer.byteLength(value) > MAX_BYTES || !isSitePath(value)) return false

    const decoded = decodedPath(value)
    if (decoded === null || !isSitePath(decoded)) return false

    // Browsers do not resolve `..%2F`, but a server may after decoding, so the
    // path must be outside /admin both ways.
    return (
        !ADMIN_PATH.test(decoded) &&
        !ADMIN_PATH.test(path.posix.normalize(decoded))
    )
}

/**
 * Where to send a student after sign-in: `value` unchanged when it is a path
 * on the public site, otherwise `/courses`. Never throws.
 */
export const safeStudentReturnTo = (value: unknown): string =>
    typeof value === 'string' && isSafe(value) ? value : FALLBACK
