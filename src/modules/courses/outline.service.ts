import createHttpError from 'http-errors'
import { DataSource, EntityManager } from 'typeorm'
import { CourseSection } from './course-section.entity'
import { Course } from './course.entity'
import { CourseDetail, CourseService, OutlineSection } from './course.service'
import { Lesson } from './lesson.entity'

/** The wanted order of every section and lesson of a course. */
export interface OutlineInput {
    sections: { id: number; lessonIds: number[] }[]
}

/**
 * Locks the course row until the transaction ends, so changes to one course's
 * outline run one at a time. Null if the course does not exist.
 */
export const lockCourse = (manager: EntityManager, courseId: number) =>
    manager.getRepository(Course).findOne({
        where: { id: courseId },
        lock: { mode: 'pessimistic_write' },
    })

/** True when `given` lists each of the `actual` ids exactly once. */
const listsExactly = (given: number[], actual: { id: number }[]) => {
    const unique = new Set(given)
    return (
        given.length === actual.length &&
        unique.size === given.length &&
        actual.every(({ id }) => unique.has(id))
    )
}

/** Throws 409 unless `input` matches the sections and lessons of the course. */
const assertSameOutline = async (
    manager: EntityManager,
    courseId: number,
    { sections }: OutlineInput,
) => {
    const query = { select: { id: true }, where: { courseId } }
    const currentSections = await manager
        .getRepository(CourseSection)
        .find(query)
    const currentLessons = await manager.getRepository(Lesson).find(query)

    const same =
        listsExactly(
            sections.map((section) => section.id),
            currentSections,
        ) &&
        listsExactly(
            sections.flatMap((section) => section.lessonIds),
            currentLessons,
        )
    if (!same) {
        throw createHttpError(409, 'The outline changed. Reload and try again.')
    }
}

/** Writes the positions and sections given by an already checked outline. */
const writeOutline = async (
    manager: EntityManager,
    courseId: number,
    { sections }: OutlineInput,
) => {
    for (const [index, { id, lessonIds }] of sections.entries()) {
        await manager
            .getRepository(CourseSection)
            .update({ id, courseId }, { position: index + 1 })
        for (const [lessonIndex, lessonId] of lessonIds.entries()) {
            await manager.getRepository(Lesson).update(
                { id: lessonId, courseId },
                {
                    sectionId: id,
                    position: lessonIndex + 1,
                    // Reordering is not an edit, so the date readers see stays.
                    updatedAt: () => '"updatedAt"',
                },
            )
        }
    }
}

/** Sections of a course and the order of its outline. */
export class OutlineService {
    private readonly courseService: CourseService

    constructor(private readonly dataSource: DataSource) {
        this.courseService = new CourseService(dataSource)
    }

    private get sections() {
        return this.dataSource.getRepository(CourseSection)
    }

    /** Adds an empty section at the end of a course. */
    addSection = async (
        courseId: number,
        title: string,
    ): Promise<OutlineSection> => {
        const section = await this.dataSource.transaction(async (manager) => {
            if (!(await lockCourse(manager, courseId))) {
                throw createHttpError(404, 'Course not found')
            }
            const sections = manager.getRepository(CourseSection)
            const last = await sections.maximum('position', { courseId })
            return sections.save({
                courseId,
                title,
                position: (last ?? 0) + 1,
            })
        })
        const { id, position } = section
        return { id, title, position, lessons: [] }
    }

    /** Renames a section and returns it with its lessons, drafts too. */
    renameSection = async (
        id: number,
        title: string,
    ): Promise<OutlineSection> => {
        await this.sections.update({ id }, { title })
        const section = await this.sections.findOneBy({ id })
        const course =
            section &&
            (await this.courseService.findDetailById(section.courseId))
        const renamed = course?.sections.find((item) => item.id === id)
        if (!renamed) {
            throw createHttpError(404, 'Section not found')
        }
        return renamed
    }

    /** Deletes a section with its lessons. True if it existed. */
    deleteSection = async (id: number) => {
        const result = await this.sections.delete({ id })
        return (result.affected ?? 0) > 0
    }

    /**
     * Saves the order of sections and lessons, moving lessons between sections.
     * Nothing changes unless the outline lists all of them exactly once.
     */
    saveOutline = async (
        courseId: number,
        input: OutlineInput,
    ): Promise<CourseDetail> => {
        await this.dataSource.transaction(async (manager) => {
            if (!(await lockCourse(manager, courseId))) {
                throw createHttpError(404, 'Course not found')
            }
            await assertSameOutline(manager, courseId, input)
            await writeOutline(manager, courseId, input)
        })
        const course = await this.courseService.findDetailById(courseId)
        if (!course) {
            throw createHttpError(404, 'Course not found')
        }
        return course
    }
}
