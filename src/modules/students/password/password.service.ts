import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import { Config } from '../../../config'

const COST = Config.NODE_ENV === 'test' ? 4 : 10

/** The same bytes for the same text, whichever keyboard typed it. */
const normalize = (password: string) => password.normalize('NFC')

/** Bcrypt reads at most 72 bytes and ignores the rest. */
export const passwordBytes = (password: string) =>
    Buffer.byteLength(normalize(password))

/** Hashes and compares student passwords. */
export class PasswordService {
    /** Of a password nobody knows, to compare with when there is no account. */
    private readonly unknownHash = bcrypt.hash(
        randomBytes(32).toString('hex'),
        COST,
    )

    hash = (password: string): Promise<string> =>
        bcrypt.hash(normalize(password), COST)

    /** Takes as long without a hash, so its time does not tell of an account. */
    matches = async (
        password: string,
        hash: string | null | undefined,
    ): Promise<boolean> => {
        const isSame = await bcrypt.compare(
            normalize(password),
            hash ?? (await this.unknownHash),
        )
        return isSame && Boolean(hash)
    }
}
