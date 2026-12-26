import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import { PaginationQuery } from '../../common/types'
import { TrashService, TrashType } from './trash.service'

const LABELS = { course: 'Course', section: 'Section', lesson: 'Lesson' }

/** HTTP handlers for deleting and restoring courses, sections and lessons. */
export class TrashController {
    constructor(
        private readonly trashService: TrashService,
        private readonly logger: Logger,
    ) {}

    /** Handler that moves the item of this type and `:id` to the trash. */
    moveToTrash = (type: TrashType) => async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        if (!(await this.trashService.trash(type, id))) {
            throw createHttpError(404, `${LABELS[type]} not found`)
        }
        this.logger.info(`${LABELS[type]} moved to trash`, { id })
        res.status(204).send()
    }

    list = async (req: Request, res: Response) => {
        res.json(
            await this.trashService.list(matchedData<PaginationQuery>(req)),
        )
    }

    restore = async (req: Request, res: Response) => {
        const { type, id } = matchedData<{ type: TrashType; id: number }>(req)
        if (!(await this.trashService.restore(type, id))) {
            throw createHttpError(404, `${LABELS[type]} is not in the trash`)
        }
        this.logger.info(`${LABELS[type]} restored`, { id })
        res.status(204).send()
    }

    deleteForever = async (req: Request, res: Response) => {
        const { type, id } = matchedData<{ type: TrashType; id: number }>(req)
        if (!(await this.trashService.deleteForever(type, id))) {
            throw createHttpError(404, `${LABELS[type]} is not in the trash`)
        }
        this.logger.info(`${LABELS[type]} deleted forever`, { id })
        res.status(204).send()
    }
}
