import { Response } from 'express'
import { matchedData } from 'express-validator'
import { StudentRequest } from './loadStudent'
import { ProgressService } from './progress.service'
import { SessionService } from './session.service'
import { clearStudentCookie, getStudentToken } from './student-cookies'

/** The signed in student; only for routes behind `requireStudent`. */
const studentId = (req: StudentRequest) => req.student!.id

/** HTTP handlers for students. */
export class StudentController {
    constructor(
        private readonly sessionService: SessionService,
        private readonly progressService: ProgressService,
    ) {}

    self = (req: StudentRequest, res: Response) => {
        if (!req.student) {
            res.json({ student: null })
            return
        }
        const { name, email, avatarUrl } = req.student
        res.json({ student: { name, email, avatarUrl } })
    }

    logout = async (req: StudentRequest, res: Response) => {
        const token = getStudentToken(req)
        if (token) await this.sessionService.delete(token)
        clearStudentCookie(res)
        res.status(204).send()
    }

    progress = async (req: StudentRequest, res: Response) => {
        const completedLessonIds =
            await this.progressService.completedLessonIds(
                studentId(req),
                String(req.params.slug),
            )
        res.json({ completedLessonIds })
    }

    complete = async (req: StudentRequest, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        await this.progressService.complete(studentId(req), id)
        res.status(204).send()
    }

    uncomplete = async (req: StudentRequest, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        await this.progressService.uncomplete(studentId(req), id)
        res.status(204).send()
    }
}
