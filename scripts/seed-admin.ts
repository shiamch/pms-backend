/**
 * Creates the owner (admin) account from the ADMIN_* env variables.
 *
 * Usage:  pnpm seed:admin            (uses .env.dev)
 *         NODE_ENV=prod pnpm seed:admin
 *
 * Safe to run more than once: if a user already exists, nothing is changed.
 * There is no /register route, so this is the only way to create the account.
 */
import 'reflect-metadata'
import bcrypt from 'bcrypt'
import { AppDataSource } from '../src/config/data-source'
import { User } from '../src/modules/users/user.entity'

const MIN_PASSWORD_LENGTH = 12

/** Reads a required env variable or exits with a clear message. */
const requireEnv = (name: string): string => {
    const value = process.env[name]?.trim()
    if (!value) {
        console.error(`Missing ${name} in the env file.`)
        process.exit(1)
    }
    return value
}

const main = async () => {
    const firstName = requireEnv('ADMIN_FIRST_NAME')
    const lastName = requireEnv('ADMIN_LAST_NAME')
    const email = requireEnv('ADMIN_EMAIL').toLowerCase()
    const password = requireEnv('ADMIN_PASSWORD')

    if (password.length < MIN_PASSWORD_LENGTH) {
        console.error(
            `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`,
        )
        process.exit(1)
    }

    await AppDataSource.initialize()
    const userRepository = AppDataSource.getRepository(User)

    const existing = await userRepository.count()
    if (existing > 0) {
        console.log('An admin user already exists. Nothing to do.')
        await AppDataSource.destroy()
        return
    }

    const user = await userRepository.save({
        firstName,
        lastName,
        email,
        password: await bcrypt.hash(password, 10),
    })
    console.log(`Admin user created (id ${user.id}, ${email}).`)
    await AppDataSource.destroy()
}

main().catch(async (error: unknown) => {
    console.error('Seeding failed:', error)
    if (AppDataSource.isInitialized) await AppDataSource.destroy()
    process.exit(1)
})
