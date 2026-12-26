import createHttpError from 'http-errors'
import {
    DataSource,
    EntityManager,
    FindOptionsWhere,
    IsNull,
    Not,
} from 'typeorm'
import { Paginated, PaginationQuery } from '../../common/types'
import { CourseSection } from './course-section.entity'
import { Course } from './course.entity'
import { Lesson } from './lesson.entity'
import { lockCourse } from './lock-course'

export const TRASH_TYPES = ['course', 'section', 'lesson'] as const

export type TrashType = (typeof TRASH_TYPES)[number]

/** One thing that was moved to the trash, with whatever went along with it. */
export interface TrashItem {
    type: TrashType
    id: number
    title: string
    courseId: number
    courseTitle: string
    /** Restoring it makes something public at once. */
    willBePublic: boolean
    /** Items in it with a trash row of their own; deleting it forever takes them too. */
    separateItems: number
    deletedAt: Date
}

const ENTITIES = { course: Course, section: CourseSection, lesson: Lesson }

// Being in the trash is not an edit, so the date readers see stays.
const KEEP_DATE = { updatedAt: () => '"updatedAt"' }

/**
 * Everything in the trash. A section or lesson that went along with its parent
 * has the same `deletedAt` and is left out.
 */
const TRASH_ROWS = `
    SELECT 'course' AS "type", c."id", c."title",
        c."id" AS "courseId", c."title" AS "courseTitle",
        c."status" = 'published' AS "willBePublic",
        ((
            SELECT COUNT(*) FROM "course_sections" s
            WHERE s."courseId" = c."id" AND s."deletedAt" <> c."deletedAt"
        ) + (
            SELECT COUNT(*) FROM "lessons" l
                JOIN "course_sections" s ON s."id" = l."sectionId"
            WHERE l."courseId" = c."id"
                AND l."deletedAt" IS DISTINCT FROM s."deletedAt"
        ))::int AS "separateItems",
        c."deletedAt"
    FROM "courses" c
    WHERE c."deletedAt" IS NOT NULL
    UNION ALL
    SELECT 'section', s."id", s."title", c."id", c."title",
        c."deletedAt" IS NULL AND c."status" = 'published' AND EXISTS (
            SELECT 1 FROM "lessons" l
            WHERE l."sectionId" = s."id" AND l."deletedAt" = s."deletedAt"
                AND l."status" = 'published'
        ),
        (
            SELECT COUNT(*) FROM "lessons" l
            WHERE l."sectionId" = s."id" AND l."deletedAt" <> s."deletedAt"
        )::int,
        s."deletedAt"
    FROM "course_sections" s JOIN "courses" c ON c."id" = s."courseId"
    WHERE s."deletedAt" IS NOT NULL
        AND s."deletedAt" IS DISTINCT FROM c."deletedAt"
    UNION ALL
    SELECT 'lesson', l."id", l."title", c."id", c."title",
        c."deletedAt" IS NULL AND s."deletedAt" IS NULL
            AND c."status" = 'published' AND l."status" = 'published',
        0,
        l."deletedAt"
    FROM "lessons" l
        JOIN "course_sections" s ON s."id" = l."sectionId"
        JOIN "courses" c ON c."id" = l."courseId"
    WHERE l."deletedAt" IS NOT NULL
        AND l."deletedAt" IS DISTINCT FROM s."deletedAt"`

/** Moves the live lessons that match to the trash. Returns how many. */
export const trashLessons = async (
    manager: EntityManager,
    where: FindOptionsWhere<Lesson>,
    deletedAt: Date,
) => {
    const result = await manager
        .getRepository(Lesson)
        .update({ ...where, deletedAt: IsNull() }, { ...KEEP_DATE, deletedAt })
    return result.affected ?? 0
}

const inTrash = (id: number) => ({
    where: { id, deletedAt: Not(IsNull()) },
    withDeleted: true,
})

/** Locks the course of a trashed item. Throws 409 if it is in the trash too. */
const lockLiveCourse = async (manager: EntityManager, courseId: number) => {
    if (await lockCourse(manager, courseId)) return
    throw createHttpError(409, 'Restore the course first.')
}

const restoreCourse = async (manager: EntityManager, id: number) => {
    const course = await manager.getRepository(Course).findOne({
        ...inTrash(id),
        lock: { mode: 'pessimistic_write' },
    })
    if (!course?.deletedAt) return false

    // Only what went to the trash together comes back together.
    const { deletedAt } = course
    const live = { deletedAt: null }
    await manager
        .getRepository(Lesson)
        .update({ courseId: id, deletedAt }, { ...KEEP_DATE, ...live })
    await manager
        .getRepository(CourseSection)
        .update({ courseId: id, deletedAt }, live)
    await manager
        .getRepository(Course)
        .update({ id }, { ...KEEP_DATE, ...live })
    return true
}

const restoreSection = async (manager: EntityManager, id: number) => {
    const sections = manager.getRepository(CourseSection)
    const found = await sections.findOne(inTrash(id))
    if (!found) return false
    const { courseId } = found
    await lockLiveCourse(manager, courseId)
    // Read again: it may have changed while waiting.
    const section = await sections.findOne(inTrash(id))
    if (!section?.deletedAt) return false

    const { deletedAt } = section
    const last = await sections.maximum('position', { courseId })
    await sections.update(
        { id },
        { deletedAt: null, position: (last ?? 0) + 1 },
    )
    await manager
        .getRepository(Lesson)
        .update({ sectionId: id, deletedAt }, { ...KEEP_DATE, deletedAt: null })
    return true
}

const restoreLesson = async (manager: EntityManager, id: number) => {
    const lessons = manager.getRepository(Lesson)
    const found = await lessons.findOne(inTrash(id))
    if (!found) return false
    await lockLiveCourse(manager, found.courseId)
    // Read again: it may have changed while waiting.
    const lesson = await lessons.findOne(inTrash(id))
    if (!lesson) return false

    const { sectionId } = lesson
    if (
        !(await manager
            .getRepository(CourseSection)
            .existsBy({ id: sectionId }))
    ) {
        throw createHttpError(409, 'Restore the section first.')
    }
    const last = await lessons.maximum('position', { sectionId })
    await lessons.update(
        { id },
        { ...KEEP_DATE, deletedAt: null, position: (last ?? 0) + 1 },
    )
    return true
}

const RESTORE = {
    course: restoreCourse,
    section: restoreSection,
    lesson: restoreLesson,
}

const trashCourse = async (manager: EntityManager, id: number) => {
    if (!(await lockCourse(manager, id))) return false
    const deletedAt = new Date()
    await trashLessons(manager, { courseId: id }, deletedAt)
    await manager
        .getRepository(CourseSection)
        .update({ courseId: id, deletedAt: IsNull() }, { deletedAt })
    await manager
        .getRepository(Course)
        .update({ id }, { ...KEEP_DATE, deletedAt })
    return true
}

const trashSection = async (manager: EntityManager, id: number) => {
    const sections = manager.getRepository(CourseSection)
    const section = await sections.findOneBy({ id })
    if (!section || !(await lockCourse(manager, section.courseId))) return false
    const deletedAt = new Date()
    const result = await sections.update(
        { id, deletedAt: IsNull() },
        { deletedAt },
    )
    if (!result.affected) return false
    await trashLessons(manager, { sectionId: id }, deletedAt)
    return true
}

const trashLesson = async (manager: EntityManager, id: number) => {
    const lesson = await manager.getRepository(Lesson).findOneBy({ id })
    if (!lesson || !(await lockCourse(manager, lesson.courseId))) return false
    return (await trashLessons(manager, { id }, new Date())) > 0
}

const TRASH = {
    course: trashCourse,
    section: trashSection,
    lesson: trashLesson,
}

/**
 * The trash of courses, sections and lessons. Rows stay in their tables with a
 * `deletedAt`, so student progress and slugs are kept for a restore.
 */
export class TrashService {
    constructor(private readonly dataSource: DataSource) {}

    /** Moves an item and what is in it to the trash. False if it is not live. */
    trash = (type: TrashType, id: number): Promise<boolean> =>
        this.dataSource.transaction((manager) => TRASH[type](manager, id))

    /**
     * Brings an item back with what went along with it; a section or lesson goes
     * to the end. False if it is not in the trash, 409 if its parent is.
     */
    restore = (type: TrashType, id: number): Promise<boolean> =>
        this.dataSource.transaction((manager) => RESTORE[type](manager, id))

    /** Deletes a trashed item for good, with student progress. */
    deleteForever = async (type: TrashType, id: number): Promise<boolean> => {
        const result = await this.dataSource
            .getRepository<Course | CourseSection | Lesson>(ENTITIES[type])
            .delete({ id, deletedAt: Not(IsNull()) })
        return (result.affected ?? 0) > 0
    }

    /** Lists the trash, newest first. */
    list = async ({
        currentPage,
        perPage,
    }: PaginationQuery): Promise<Paginated<TrashItem>> => {
        const [count] = await this.dataSource.query<{ total: number }[]>(
            `SELECT COUNT(*)::int AS "total" FROM (${TRASH_ROWS}) t`,
        )
        const data = await this.dataSource.query<TrashItem[]>(
            `SELECT * FROM (${TRASH_ROWS}) t
            ORDER BY "deletedAt" DESC, "type", "id" LIMIT $1 OFFSET $2`,
            [perPage, (currentPage - 1) * perPage],
        )
        return { data, total: count?.total ?? 0, currentPage, perPage }
    }
}
