import { Config } from '../../../config'
import { OAuthError, OAuthProfile, OAuthProvider } from './oauth-provider'

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const PROFILE_URL = 'https://openidconnect.googleapis.com/v1/userinfo'
const TIMEOUT_MS = 10_000

/**
 * Sends a request to Google and returns the JSON object it answers with.
 * Errors name only the request: parse errors can quote the body.
 */
const requestJson = async (
    what: 'token' | 'profile',
    url: string,
    init: RequestInit,
): Promise<Record<string, unknown>> => {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const response = await fetch(url, { ...init, signal }).catch(() => {
        throw new OAuthError(`Google ${what} request got no answer`)
    })
    if (!response.ok) {
        throw new OAuthError(
            `Google ${what} request failed with status ${response.status}`,
        )
    }
    const body: unknown = await response.json().catch(() => null)
    if (typeof body !== 'object' || body === null) {
        throw new OAuthError(`Google ${what} answer is not a JSON object`)
    }
    return body as Record<string, unknown>
}

/** Reads a text field that a sign-in cannot do without. */
const requiredText = (body: Record<string, unknown>, field: string) => {
    const value = body[field]
    if (typeof value !== 'string' || !value) {
        throw new OAuthError(`Google answer has no ${field}`)
    }
    return value
}

const fetchAccessToken = async (code: string, codeVerifier: string) => {
    const body = await requestJson('token', TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            code_verifier: codeVerifier,
            client_id: Config.GOOGLE_CLIENT_ID,
            client_secret: Config.GOOGLE_CLIENT_SECRET,
            redirect_uri: Config.GOOGLE_REDIRECT_URI,
        }),
    })
    return requiredText(body, 'access_token')
}

const toProfile = (body: Record<string, unknown>): OAuthProfile => ({
    providerUserId: requiredText(body, 'sub'),
    email: requiredText(body, 'email'),
    emailVerified: body.email_verified === true,
    name: typeof body.name === 'string' ? body.name : '',
    avatarUrl: typeof body.picture === 'string' ? body.picture : null,
})

/** Sign in with Google. Its tokens are used once and never stored. */
export const googleProvider: OAuthProvider = {
    name: 'google',

    isConfigured: () =>
        Boolean(Config.GOOGLE_CLIENT_ID && Config.GOOGLE_CLIENT_SECRET),

    authorizationUrl: ({ state, codeChallenge }) => {
        const query = new URLSearchParams({
            client_id: Config.GOOGLE_CLIENT_ID,
            redirect_uri: Config.GOOGLE_REDIRECT_URI,
            response_type: 'code',
            scope: 'openid email profile',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
        })
        return `${AUTHORIZE_URL}?${query.toString()}`
    },

    fetchProfile: async ({ code, codeVerifier }) => {
        const accessToken = await fetchAccessToken(code, codeVerifier)
        const body = await requestJson('profile', PROFILE_URL, {
            headers: { Authorization: `Bearer ${accessToken}` },
        })
        return toProfile(body)
    },
}
