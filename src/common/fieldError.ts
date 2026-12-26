/**
 * A 400 about one field of the request body, for rules that need stored data.
 * It is sent in the same shape as an express-validator error.
 */
export class FieldError extends Error {
    readonly status = 400

    constructor(
        readonly field: string,
        message: string,
    ) {
        super(message)
        this.name = 'BadRequestError'
    }
}
