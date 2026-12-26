import createHttpError from 'http-errors'
import { DataSource, In } from 'typeorm'
import { translateDbErrors } from '../../common/dbErrors'
import { CourseService } from '../courses/course.service'
import { LessonService } from '../courses/lesson.service'
import { LessonCompletion } from './lesson-completion.entity'

const lessonNotFound = () => createHttpError(404, 'Lesson not found')

/** Which lessons a student has completed. Only public lessons count. */
export class ProgressService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly lessonService: LessonService,
        private readonly courseService: CourseService,
    ) {}

    private get completions() {
        return this.dataSource.getRepository(LessonCompletion)
    }

    private assertPublic = async (lessonId: number) => {
        if (!(await this.lessonService.findPublicById(lessonId))) {
            throw lessonNotFound()
        }
    }

    /** Marks a public lesson as complete. Repeating it changes nothing. */
    complete = async (studentId: number, lessonId: number): Promise<void> => {
        await this.assertPublic(lessonId)
        const insert = this.completions
            .createQueryBuilder()
            .insert()
            .values({ studentId, lessonId })
            .orIgnore()
            .updateEntity(false)
            .execute()
        // The lesson can be deleted between the check and the insert.
        await translateDbErrors(insert, { foreignKey: lessonNotFound() })
    }

    /** Removes the mark from a public lesson, if it has one. */
    uncomplete = async (studentId: number, lessonId: number): Promise<void> => {
        await this.assertPublic(lessonId)
        await this.completions.delete({ studentId, lessonId })
    }

    /** Ids of the completed public lessons of a published course. */
    completedLessonIds = async (
        studentId: number,
        courseSlug: string,
    ): Promise<number[]> => {
        const course =
            await this.courseService.findPublishedDetailBySlug(courseSlug)
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        const published = course.sections.flatMap((section) =>
            section.lessons.map((lesson) => lesson.id),
        )
        const completions = await this.completions.findBy({
            studentId,
            lessonId: In(published),
        })
        return completions.map((completion) => completion.lessonId)
    }
}
