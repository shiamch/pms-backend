const VIDEO_ID = /^[\w-]{11}$/
const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com']

/** The part of a YouTube URL that should hold the video id, if any. */
const idCandidate = ({ hostname, pathname, searchParams }: URL) => {
    const [, first, second, ...rest] = pathname.split('/')
    if (hostname === 'youtu.be') return second === undefined ? first : null
    if (!YOUTUBE_HOSTS.includes(hostname)) return null
    if (first === 'watch' && second === undefined) return searchParams.get('v')
    if (first !== 'embed' && first !== 'shorts') return null
    return rest.length === 0 ? second : null
}

/**
 * The video id of a `watch`, `youtu.be`, `embed` or `shorts` URL,
 * or null for anything else.
 */
export const parseYoutubeId = (url: string): string | null => {
    const parsed = URL.parse(url)
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) return null
    const id = idCandidate(parsed)
    return id && VIDEO_ID.test(id) ? id : null
}
