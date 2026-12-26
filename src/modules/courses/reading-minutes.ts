const WORDS_PER_MINUTE = 200

/** Estimated minutes to read `markdown`, rounded up, at least 1. */
export const readingMinutes = (markdown: string): number => {
    const words = markdown.split(/\s+/).filter(Boolean).length
    return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}
