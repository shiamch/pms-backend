import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import { LessonInput, LessonService, UpdateLessonInput } from './lesson.service'

/** HTTP handlers for lessons. */
export class LessonController {
    constructor(
        private readonly lessonService: LessonService,
        private readonly logger: Logger,
    ) {}

    // ----- Public (visitors): only published lessons of published courses -----

    publicGet = async (req: Request, res: Response) => {
        const lesson = await this.lessonService.findPublic(
            String(req.params.slug),
            String(req.params.lessonSlug),
        )
        if (!lesson) {
            throw createHttpError(404, 'Lesson not found')
        }
        res.json(lesson)
    }

    // ----- Admin (owner): every lesson, any status -----

    adminGetById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const lesson = await this.lessonService.findById(id)
        if (!lesson) {
            throw createHttpError(404, 'Lesson not found')
        }
        res.json(lesson)
    }

    create = async (req: Request, res: Response) => {
        // `id` is the section the lesson goes into.
        const { id, ...input } = matchedData<LessonInput & { id: number }>(req)
        const lesson = await this.lessonService.create(id, input)
        this.logger.info('Lesson created', { id: lesson.id })
        res.status(201).json(lesson)
    }

    update = async (req: Request, res: Response) => {
        // `includeOptionals` keeps explicit nulls, which clear a field.
        const { id, ...input } = matchedData<
            UpdateLessonInput & { id: number }
        >(req, { includeOptionals: true })
        const lesson = await this.lessonService.update(id, input)
        if (!lesson) {
            throw createHttpError(404, 'Lesson not found')
        }
        this.logger.info('Lesson updated', { id })
        res.json(lesson)
    }

    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.lessonService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Lesson not found')
        }
        this.logger.info('Lesson deleted', { id })
        res.status(204).send()
    }
}
