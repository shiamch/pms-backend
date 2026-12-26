import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import createHttpError from 'http-errors'
import { Logger } from 'winston'
import {
    CourseService,
    CreateCourseInput,
    ListCoursesQuery,
    UpdateCourseInput,
} from './course.service'

/** HTTP handlers for courses. */
export class CourseController {
    constructor(
        private readonly courseService: CourseService,
        private readonly logger: Logger,
    ) {}

    // ----- Public (visitors): only published courses and lessons -----

    publicList = async (req: Request, res: Response) => {
        res.json(
            await this.courseService.list(matchedData<ListCoursesQuery>(req), {
                publicOnly: true,
            }),
        )
    }

    publicGetBySlug = async (req: Request, res: Response) => {
        const course = await this.courseService.findPublishedDetailBySlug(
            String(req.params.slug),
        )
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        res.json(course)
    }

    // ----- Admin (owner): every course, any status -----

    adminList = async (req: Request, res: Response) => {
        res.json(
            await this.courseService.list(matchedData<ListCoursesQuery>(req), {
                publicOnly: false,
            }),
        )
    }

    adminGetById = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const course = await this.courseService.findDetailById(id)
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        res.json(course)
    }

    create = async (req: Request, res: Response) => {
        const course = await this.courseService.create(
            matchedData<CreateCourseInput>(req),
        )
        this.logger.info('Course created', { id: course.id })
        res.status(201).json(course)
    }

    update = async (req: Request, res: Response) => {
        // `includeOptionals` keeps explicit nulls, which clear a field.
        const { id, ...input } = matchedData<
            UpdateCourseInput & { id: number }
        >(req, { includeOptionals: true })
        const course = await this.courseService.update(id, input)
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        this.logger.info('Course updated', { id })
        res.json(course)
    }

    remove = async (req: Request, res: Response) => {
        const { id } = matchedData<{ id: number }>(req)
        const deleted = await this.courseService.delete(id)
        if (!deleted) {
            throw createHttpError(404, 'Course not found')
        }
        this.logger.info('Course deleted', { id })
        res.status(204).send()
    }
}
