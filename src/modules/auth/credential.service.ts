import bcrypt from 'bcrypt'

export class CredentialService {
    /** Returns true if the plain password matches the bcrypt hash. */
    comparePassword = (password: string, passwordHash: string) =>
        bcrypt.compare(password, passwordHash)
}
