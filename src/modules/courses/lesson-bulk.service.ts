import createHttpError from 'http-errors'
import { DataSource, EntityManager, In } from 'typeorm'
import { FieldError } from '../../common/fieldError'
import { CourseDetail, CourseService } from './course.service'
import { PublishStatus } from './course.entity'
import { Lesson } from './lesson.entity'
import { isBlankLesson, setStatus } from './lesson.service'
import { lockCourse } from './lock-course'
import { trashLessons } from './trash.service'

export const BULK_ACTIONS = ['publish', 'unpublish', 'trash'] as const

export interface BulkInput {
    action: (typeof BULK_ACTIONS)[number]
    lessonIds: number[]
}

/** Throws 400 naming the lessons that have neither text nor a video. */
const assertNoneBlank = (lessons: Lesson[]) => {
    const blank = lessons.filter(isBlankLesson)
    if (blank.length === 0) return
    const titles = blank.map(({ title }) => `“${title}”`).join(', ')
    throw new FieldError(
        'lessonIds',
        `Add some text or a video before publishing: ${titles}.`,
    )
}

const changeStatus = async (
    manager: EntityManager,
    lessons: Lesson[],
    status: PublishStatus,
) => {
    const changed = lessons.filter((lesson) => lesson.status !== status)
    if (status === PublishStatus.PUBLISHED) assertNoneBlank(changed)
    changed.forEach((lesson) => setStatus(lesson, status))
    await manager.getRepository(Lesson).save(changed)
}

/** Changes many lessons of a course at once. */
export class LessonBulkService {
    private readonly courseService: CourseService

    constructor(private readonly dataSource: DataSource) {
        this.courseService = new CourseService(dataSource)
    }

    /**
     * Publishes, unpublishes or trashes lessons of a course, all or none.
     * Throws 409 if one of them is no longer in the outline.
     */
    apply = async (
        courseId: number,
        { action, lessonIds }: BulkInput,
    ): Promise<CourseDetail> => {
        const ids = [...new Set(lessonIds)]
        await this.dataSource.transaction(async (manager) => {
            if (!(await lockCourse(manager, courseId))) {
                throw createHttpError(404, 'Course not found')
            }
            const lessons = await manager.getRepository(Lesson).find({
                where: { id: In(ids), courseId },
                order: { position: 'ASC', id: 'ASC' },
            })
            if (lessons.length !== ids.length) {
                throw createHttpError(
                    409,
                    'The outline changed. Reload and try again.',
                )
            }
            if (action === 'trash') {
                await trashLessons(manager, { id: In(ids) }, new Date())
                return
            }
            const { PUBLISHED, DRAFT } = PublishStatus
            const status = action === 'publish' ? PUBLISHED : DRAFT
            await changeStatus(manager, lessons, status)
        })
        const course = await this.courseService.findDetailById(courseId)
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        return course
    }
}
