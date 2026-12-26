/** What a provider says about the person who signed in. Untrusted input. */
export interface OAuthProfile {
    providerUserId: string
    email: string
    emailVerified: boolean
    name: string
    avatarUrl: string | null
}

/** A site people can sign in with. */
export interface OAuthProvider {
    name: 'google'
    isConfigured(): boolean
    authorizationUrl(input: { state: string; codeChallenge: string }): string
    fetchProfile(input: {
        code: string
        codeVerifier: string
    }): Promise<OAuthProfile>
}

/**
 * An expected reason to refuse a sign-in. The message is logged, so it must
 * never contain a code, token, state or anything about the person.
 */
export class OAuthError extends Error {
    override name = 'OAuthError'
}
