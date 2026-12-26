import nodemailer from 'nodemailer'
import { Config } from '../../config'
import type { Mailer } from './mailer'

const TLS_PORT = 465
const TIMEOUT_MS = 10_000

/** Only the kind of failure: messages of SMTP servers quote addresses. */
const failureOf = (err: unknown) => {
    const { code, responseCode } = err as {
        code?: unknown
        responseCode?: unknown
    }
    return [code, responseCode].filter(Boolean).join(' ') || 'unknown'
}

/** Sends mail through an SMTP server, always over TLS. */
export const createSmtpMailer = ({
    host,
    port,
    user,
    password,
    from,
}: NonNullable<typeof Config.SMTP>): Mailer => {
    const transport = nodemailer.createTransport({
        host,
        port,
        secure: port === TLS_PORT,
        requireTLS: port !== TLS_PORT,
        auth: { user, pass: password },
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
    })
    return {
        isConfigured: () => true,
        send: async ({ to, subject, text }) => {
            try {
                await transport.sendMail({
                    from,
                    // An object, so the address is never read as a list.
                    to: { name: '', address: to },
                    subject,
                    text,
                })
            } catch (err) {
                // No `cause`: it would bring the address into the logs.
                // eslint-disable-next-line preserve-caught-error
                throw new Error(`Mail was not sent: ${failureOf(err)}`)
            }
        },
    }
}
