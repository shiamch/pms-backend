import { readingMinutes } from '../../src/modules/courses/reading-minutes'

/** Builds a text of `count` copies of `word`. */
const words = (count: number, word = 'word') =>
    Array(count).fill(word).join(' ')

describe('readingMinutes', () => {
    it('is at least 1 minute', () => {
        expect(readingMinutes('')).toBe(1)
    })

    it('rounds up at 200 words per minute', () => {
        expect(readingMinutes(words(200))).toBe(1)
        expect(readingMinutes(words(201))).toBe(2)
    })

    it('counts Bangla words', () => {
        expect(readingMinutes(words(201, 'বাংলা'))).toBe(2)
    })
})
