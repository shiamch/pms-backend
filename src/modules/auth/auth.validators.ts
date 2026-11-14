import { checkSchema } from 'express-validator'

export const loginValidator = checkSchema(
    {
        email: {
            trim: true,
            notEmpty: { errorMessage: 'Email is required' },
            isEmail: { errorMessage: 'Email is invalid' },
            toLowerCase: true,
        },
        password: {
            isString: { errorMessage: 'Password is required' },
            notEmpty: { errorMessage: 'Password is required' },
        },
    },
    ['body'],
)
