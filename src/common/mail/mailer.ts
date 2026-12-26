import { Config } from '../../config'
import { createSmtpMailer } from './smtp.mailer'

/** A plain text mail to one person. */
export interface Mail {
    to: string
    subject: string
    text: string
}

/** Something that can send mail. */
export interface Mailer {
    isConfigured(): boolean
    send(mail: Mail): Promise<void>
}

/**
 * For development without a mail service: shows the mail in the terminal. Not
 * through the logger, which also writes to a file and would keep the code.
 */
const terminalMailer: Mailer = {
    isConfigured: () => true,
    send: ({ to, subject, text }) => {
        process.stdout.write(
            `\n--- Mail to ${to} ---\n${subject}\n\n${text}\n---\n\n`,
        )
        return Promise.resolve()
    },
}

const missingMailer: Mailer = {
    isConfigured: () => false,
    send: () => Promise.reject(new Error('Mail is not configured')),
}

const chooseMailer = (): Mailer => {
    if (Config.SMTP) return createSmtpMailer(Config.SMTP)
    return Config.NODE_ENV === 'dev' ? terminalMailer : missingMailer
}

/** The mailer of this server. */
export const mailer: Mailer = chooseMailer()
