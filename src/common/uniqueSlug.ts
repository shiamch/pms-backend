import { slugify } from './slugify'

/**
 * Returns a slug based on `source` for which `isTaken` is false,
 * adding -2, -3, ... when needed. `fallback` is used when `source` has
 * no letters or numbers.
 */
export const uniqueSlug = async (
    source: string,
    fallback: string,
    isTaken: (slug: string) => Promise<boolean>,
): Promise<string> => {
    const base = slugify(source) || fallback
    let candidate = base
    let suffix = 2
    while (await isTaken(candidate)) {
        candidate = `${base}-${suffix}`
        suffix += 1
    }
    return candidate
}
