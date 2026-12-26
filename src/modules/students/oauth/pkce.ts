import { createHash, randomBytes } from 'node:crypto'

/** A random value for `state` or for a PKCE code verifier. */
export const randomToken = () => randomBytes(32).toString('base64url')

/** The S256 PKCE challenge of a code verifier. */
export const codeChallengeOf = (codeVerifier: string) =>
    createHash('sha256').update(codeVerifier).digest('base64url')
