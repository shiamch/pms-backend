import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import { OutlineInput, OutlineService } from './outline.service'

/** HTTP handlers for sections and the outline order. Owner only. */
export class OutlineController {
    constructor(
        private readonly outlineService: OutlineService,
        private readonly logger: Logger,
    ) {}

    addSection = async (req: Request, res: Response) => {
        const { id, title } = matchedData<{ id: number; title: string }>(req)
        const section = await this.outlineService.addSection(id, title)
        this.logger.info('Section created', { id: section.id })
        res.status(201).json(section)
    }

    renameSection = async (req: Request, res: Response) => {
        const { id, title } = matchedData<{ id: number; title: string }>(req)
        const section = await this.outlineService.renameSection(id, title)
        this.logger.info('Section renamed', { id })
        res.json(section)
    }

    removeSection = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.outlineService.deleteSection(id)
        if (!deleted) {
            throw createHttpError(404, 'Section not found')
        }
        this.logger.info('Section deleted', { id })
        res.status(204).send()
    }

    save = async (req: Request, res: Response) => {
        const { id, ...input } = matchedData<OutlineInput & { id: number }>(req)
        const course = await this.outlineService.saveOutline(id, input)
        this.logger.info('Course outline saved', { id })
        res.json(course)
    }
}
