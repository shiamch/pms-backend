import { parseYoutubeId } from '../../src/modules/courses/youtube'

describe('parseYoutubeId', () => {
    it.each([
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5',
        'https://youtu.be/dQw4w9WgXcQ?si=x',
        'https://www.youtube.com/embed/dQw4w9WgXcQ',
        'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    ])('reads the id from %s', (url) => {
        expect(parseYoutubeId(url)).toBe('dQw4w9WgXcQ')
    })

    it.each([
        'https://evil.com/watch?v=dQw4w9WgXcQ',
        'https://youtube.com.evil.com/embed/dQw4w9WgXcQ',
        'https://youtu.be/short',
        'not a url',
        'javascript://youtu.be/dQw4w9WgXcQ',
        'https://www.youtube.com/watch',
        'https://www.youtube.com/channel/dQw4w9WgXcQ',
        'https://www.youtube.com/embed/dQw4w9WgXcQ/extra',
    ])('rejects %s', (url) => {
        expect(parseYoutubeId(url)).toBeNull()
    })
})
