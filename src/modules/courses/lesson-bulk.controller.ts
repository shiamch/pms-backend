import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import { Logger } from 'winston'
import { BulkInput, LessonBulkService } from './lesson-bulk.service'

/** HTTP handler for changing many lessons at once. Owner only. */
export class LessonBulkController {
    constructor(
        private readonly bulkService: LessonBulkService,
        private readonly logger: Logger,
    ) {}

    apply = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<BulkInput & { id: number }>(req)
        const course = await this.bulkService.apply(id, input)
        const { action, lessonIds } = input
        this.logger.info('Lessons changed', { id, action, lessonIds })
        res.json(course)
    }
}
