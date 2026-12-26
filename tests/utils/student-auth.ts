import request from 'supertest'
import app from '../../src/app'
import { Mail, mailer } from '../../src/common/mail/mailer'
import { getCookie } from '.'

export const RAHIM = {
    firstName: 'আব্দুর',
    lastName: 'রহিম',
    email: 'Rahim@Example.com',
    password: 'my-password',
}

/** Collects the mails instead of sending them. Restore with jest. */
export const fakeMailer = () => {
    const mails: Mail[] = []
    jest.spyOn(mailer, 'isConfigured').mockReturnValue(true)
    const send = jest.spyOn(mailer, 'send').mockImplementation((mail) => {
        mails.push(mail)
        return Promise.resolve()
    })
    return { mails, send }
}

/** The 6 digits in a mail, or null. */
export const codeIn = (mail: Mail | undefined) =>
    mail?.text.match(/\b\d{6}\b/)?.[0] ?? null

/** Another code than the given one. */
export const wrongCode = (code: string) =>
    code === '111111' ? '222222' : '111111'

let visitors = 0

/**
 * Posts to a student sign-in route, with the cookies of a browser. Mails are
 * limited per visitor, so each request but a sign-in comes from a new one.
 */
export const postAuth = (path: string, body: object = {}, cookie?: string) =>
    request(app)
        .post(`/api/v1/student-auth${path}`)
        .set('Cookie', cookie ? [cookie] : [])
        .set(
            'X-Forwarded-For',
            path === '/signin' ? '10.1.0.1' : `10.2.0.${++visitors % 250}`,
        )
        .send(body)

/** The cookie that ties a code to this browser, as the browser sends it. */
export const ticketOf = (response: request.Response) =>
    `studentEmailCode=${getCookie(response, 'studentEmailCode')}`

/** The student of the session that a response started. */
export const selfOf = async (response: request.Response) => {
    const session = getCookie(response, 'studentSession')
    const self = await request(app)
        .get('/api/v1/student/self')
        .set('Cookie', [`studentSession=${session}`])
    return self.body.student as object | null
}
