/**
 * Turns a title into a URL slug. Keeps unicode letters and numbers,
 * so Bangla titles stay readable (e.g. "আমার প্রথম পোস্ট" -> "আমার-প্রথম-পোস্ট").
 */
export const slugify = (text: string): string =>
    text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 200)

/** Matches a valid slug: words of letters/numbers joined by single dashes. */
export const SLUG_PATTERN = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u
