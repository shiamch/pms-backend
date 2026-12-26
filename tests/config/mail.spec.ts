import nodemailer from 'nodemailer'
import { createSmtpMailer } from '../../src/common/mail/smtp.mailer'

const SMTP = {
    host: 'smtp.example.com',
    port: 587,
    user: 'mailer',
    password: 'secret',
    from: 'Site <no-reply@example.com>',
}
const MAIL = { to: 'rahim@example.com', subject: 'Hi', text: 'Hello' }

describe('createSmtpMailer', () => {
    const sendMail = jest.fn()
    let createTransport: jest.SpyInstance

    beforeEach(() => {
        sendMail.mockReset().mockResolvedValue({})
        createTransport = jest
            .spyOn(nodemailer, 'createTransport')
            .mockReturnValue({ sendMail } as never)
    })

    afterEach(() => jest.restoreAllMocks())

    it.each([
        [587, { secure: false, requireTLS: true }],
        [465, { secure: true, requireTLS: false }],
    ])('always uses TLS on port %s', (port, tls) => {
        createSmtpMailer({ ...SMTP, port })

        expect(createTransport).toHaveBeenCalledWith(
            expect.objectContaining({
                port,
                ...tls,
                connectionTimeout: 10_000,
                socketTimeout: 10_000,
            }),
        )
    })

    it('sends to one address', async () => {
        await createSmtpMailer(SMTP).send(MAIL)

        expect(sendMail).toHaveBeenCalledWith({
            from: SMTP.from,
            to: { name: '', address: MAIL.to },
            subject: 'Hi',
            text: 'Hello',
        })
    })

    it('leaves the address out of errors', async () => {
        sendMail.mockRejectedValue(
            Object.assign(new Error('550 rahim@example.com unknown'), {
                code: 'EENVELOPE',
                responseCode: 550,
            }),
        )

        await expect(createSmtpMailer(SMTP).send(MAIL)).rejects.toThrow(
            /^Mail was not sent: EENVELOPE 550$/,
        )
    })
})
