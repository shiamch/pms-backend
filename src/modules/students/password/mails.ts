import { Mail } from '../../../common/mail/mailer'
import { Config } from '../../../config'

const siteName = () => new URL(Config.FRONTEND_URL).host

// No typed name in any mail: anyone can start a signup for any address, and
// must not be able to send a stranger text of their own.

const codeText = (purpose: string, code: string) =>
    [
        `${siteName()}-এ ${purpose} code: ${code}`,
        'Code-টা ১৫ মিনিট কাজ করবে। কাউকে দেবেন না।',
        'আপনি না চেয়ে থাকলে এই email-টা বাদ দিন, কিছুই বদলাবে না।',
    ].join('\n\n')

/** The code that finishes a signup. */
export const signUpMail = (to: string, code: string): Mail => ({
    to,
    subject: `${code} আপনার signup code`,
    text: codeText('account খোলার', code),
})

/** For someone who signs up with an email that has an account. */
export const accountExistsMail = (to: string): Mail => ({
    to,
    subject: 'আপনার account আগে থেকেই আছে',
    text: [
        `এই email দিয়ে ${siteName()}-এ আগে থেকেই একটা account আছে, তাই নতুন করে খোলার দরকার নেই।`,
        `Sign in করুন: ${Config.FRONTEND_URL}/login`,
        `Password মনে না থাকলে, বা আগে শুধু Google দিয়ে ঢুকে থাকলে, এখানে password দিন: ${Config.FRONTEND_URL}/forgot-password`,
        'আপনি signup না করে থাকলে এই email-টা বাদ দিন।',
    ].join('\n\n'),
})

/** The code that allows a new password. */
export const resetMail = (to: string, code: string): Mail => ({
    to,
    subject: `${code} আপনার password বদলানোর code`,
    text: codeText('password বদলানোর', code),
})
