import { checkSchema, ParamSchema } from 'express-validator'
import { passwordBytes } from './password.service'

const NAME_MAX = 100
const PASSWORD_MIN = 8
const PASSWORD_MAX_BYTES = 72

const email: ParamSchema = {
    isString: { errorMessage: 'Email is required', bail: true },
    trim: true,
    toLowerCase: true,
    isEmail: { errorMessage: 'Email is invalid' },
}

const name = (label: string): ParamSchema => ({
    isString: { errorMessage: `${label} is required`, bail: true },
    trim: true,
    notEmpty: { errorMessage: `${label} is required`, bail: true },
    isLength: {
        options: { max: NAME_MAX },
        errorMessage: `${label} must be at most ${NAME_MAX} characters`,
    },
    matches: {
        options: /^\P{Cc}*$/u,
        errorMessage: `${label} has characters that are not allowed`,
    },
})

const newPassword: ParamSchema = {
    isString: { errorMessage: 'Password is required', bail: true },
    custom: {
        options: (value: string) =>
            [...value].length >= PASSWORD_MIN &&
            passwordBytes(value) <= PASSWORD_MAX_BYTES,
        errorMessage: `Password must have at least ${PASSWORD_MIN} characters and at most ${PASSWORD_MAX_BYTES} bytes`,
    },
}

const code: ParamSchema = {
    isString: { errorMessage: 'Code is required', bail: true },
    matches: { options: /^\d{6}$/, errorMessage: 'Code must be 6 digits' },
}

export const signUpValidator = checkSchema(
    {
        firstName: name('First name'),
        lastName: name('Last name'),
        email,
        password: newPassword,
    },
    ['body'],
)

export const verifyValidator = checkSchema({ code }, ['body'])

export const signInValidator = checkSchema(
    {
        email,
        password: {
            isString: { errorMessage: 'Password is required', bail: true },
            notEmpty: { errorMessage: 'Password is required' },
        },
    },
    ['body'],
)

export const forgotValidator = checkSchema({ email }, ['body'])

export const resetValidator = checkSchema({ code, password: newPassword }, [
    'body',
])
