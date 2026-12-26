import createHttpError from 'http-errors'
import { DataSource, EntityManager, Not } from 'typeorm'
import { FieldError } from '../../common/fieldError'
import { uniqueSlug } from '../../common/uniqueSlug'
import { CourseSection } from './course-section.entity'
import { PublishStatus } from './course.entity'
import { assertExpectedVersion, ExpectedVersion } from './expected-version'
import { Lesson } from './lesson.entity'
import { lockCourse } from './lock-course'
import { readingMinutes } from './reading-minutes'
import { parseYoutubeId } from './youtube'

export interface LessonInput {
    title: string
    slug?: string
    content: string
    youtubeUrl?: string | null
    status?: PublishStatus
}

export type UpdateLessonInput = Partial<LessonInput> & ExpectedVersion

/** A lesson as the owner sees it. */
export interface LessonDetail {
    id: number
    courseId: number
    sectionId: number
    title: string
    slug: string
    content: string
    youtubeVideoId: string | null
    readingMinutes: number
    status: PublishStatus
    position: number
    publishedAt: Date | null
    createdAt: Date
    updatedAt: Date
}

/** A published lesson as visitors see it. */
export type PublicLesson = Omit<
    LessonDetail,
    'courseId' | 'sectionId' | 'position' | 'status'
>

const toPublicLesson = (lesson: Lesson): PublicLesson => ({
    id: lesson.id,
    title: lesson.title,
    slug: lesson.slug,
    content: lesson.content,
    youtubeVideoId: lesson.youtubeVideoId,
    readingMinutes: lesson.readingMinutes,
    publishedAt: lesson.publishedAt,
    createdAt: lesson.createdAt,
    updatedAt: lesson.updatedAt,
})

const toDetail = (lesson: Lesson): LessonDetail => ({
    ...toPublicLesson(lesson),
    courseId: lesson.courseId,
    sectionId: lesson.sectionId,
    status: lesson.status,
    position: lesson.position,
})

/** Returns a slug based on `source` that no other lesson of the course uses. */
const lessonSlug = (
    manager: EntityManager,
    courseId: number,
    source: string,
    excludeId?: number,
) =>
    uniqueSlug(source, 'lesson', (slug) =>
        manager.getRepository(Lesson).exists({
            where: {
                courseId,
                slug,
                ...(excludeId ? { id: Not(excludeId) } : {}),
            },
            // A trashed lesson keeps its slug, so it can come back at its address.
            withDeleted: true,
        }),
    )

const videoId = (youtubeUrl: string | null | undefined) =>
    youtubeUrl ? parseYoutubeId(youtubeUrl) : null

/** True if a lesson has neither text nor a video, so it cannot be published. */
export const isBlankLesson = ({
    content,
    youtubeVideoId,
}: Pick<Lesson, 'content' | 'youtubeVideoId'>) =>
    !content.trim() && !youtubeVideoId

/** Sets the status, and the publish date the first time it is published. */
export const setStatus = (lesson: Lesson, status: PublishStatus) => {
    lesson.status = status
    if (status === PublishStatus.PUBLISHED && !lesson.publishedAt) {
        lesson.publishedAt = new Date()
    }
}

/** Throws 400 if a published lesson would have neither text nor a video. */
const assertPublishable = (
    lesson: Pick<Lesson, 'status' | 'content' | 'youtubeVideoId'>,
) => {
    if (lesson.status !== PublishStatus.PUBLISHED) return
    if (!isBlankLesson(lesson)) return
    throw new FieldError(
        'content',
        'Add some text or a video before publishing.',
    )
}

/** Applies a change to a loaded lesson; omitted fields stay as they are. */
const applyChanges = (
    lesson: Lesson,
    { title, content, youtubeUrl, status }: Partial<LessonInput>,
) => {
    if (title !== undefined) lesson.title = title
    if (content !== undefined) {
        lesson.content = content
        lesson.readingMinutes = readingMinutes(content)
    }
    if (youtubeUrl !== undefined) lesson.youtubeVideoId = videoId(youtubeUrl)
    if (status !== undefined) setStatus(lesson, status)
}

/** Lesson content, for the owner and for visitors. */
export class LessonService {
    constructor(private readonly dataSource: DataSource) {}

    private get lessons() {
        return this.dataSource.getRepository(Lesson)
    }

    /** Creates a lesson at the end of a section, a draft unless said otherwise. */
    create = async (
        sectionId: number,
        input: LessonInput,
    ): Promise<LessonDetail> =>
        this.dataSource.transaction(async (manager) => {
            const status = input.status ?? PublishStatus.DRAFT
            const youtubeVideoId = videoId(input.youtubeUrl)
            const { content } = input
            assertPublishable({ status, content, youtubeVideoId })

            const sections = manager.getRepository(CourseSection)
            const section = await sections.findOneBy({ id: sectionId })
            // Look again after the lock: it may be in the trash by then.
            if (
                !section ||
                !(await lockCourse(manager, section.courseId)) ||
                !(await sections.existsBy({ id: sectionId }))
            ) {
                throw createHttpError(404, 'Section not found')
            }
            const { courseId } = section

            const lessons = manager.getRepository(Lesson)
            const last = await lessons.maximum('position', { sectionId })
            const lesson = await lessons.save(
                lessons.create({
                    courseId,
                    sectionId,
                    title: input.title,
                    slug: await lessonSlug(
                        manager,
                        courseId,
                        input.slug ?? input.title,
                    ),
                    content,
                    youtubeVideoId,
                    readingMinutes: readingMinutes(content),
                    status,
                    position: (last ?? 0) + 1,
                    publishedAt:
                        status === PublishStatus.PUBLISHED ? new Date() : null,
                }),
            )
            return toDetail(lesson)
        })

    /**
     * Updates a lesson. Returns null if it does not exist. Throws 409 if it is
     * no longer the version named by `expectedUpdatedAt`.
     */
    update = async (
        id: number,
        { expectedUpdatedAt, ...input }: UpdateLessonInput,
    ): Promise<LessonDetail | null> =>
        this.dataSource.transaction(async (manager) => {
            const lessons = manager.getRepository(Lesson)
            const found = await lessons.findOneBy({ id })
            if (!found || !(await lockCourse(manager, found.courseId))) {
                return null
            }
            // Read again: the outline may have changed while waiting.
            const lesson = await lessons.findOneBy({ id })
            if (!lesson) return null
            assertExpectedVersion(lesson, expectedUpdatedAt)

            if (input.slug !== undefined && input.slug !== lesson.slug) {
                lesson.slug = await lessonSlug(
                    manager,
                    lesson.courseId,
                    input.slug,
                    id,
                )
            }
            applyChanges(lesson, input)
            assertPublishable(lesson)
            return toDetail(await lessons.save(lesson))
        })

    /** Admin view of a lesson, or null. */
    findById = async (id: number): Promise<LessonDetail | null> => {
        const lesson = await this.lessons.findOneBy({ id })
        return lesson ? toDetail(lesson) : null
    }

    /** A lesson of a course by their slugs, only when both are published. */
    findPublic = async (
        courseSlug: string,
        slug: string,
    ): Promise<PublicLesson | null> => {
        const status = PublishStatus.PUBLISHED
        const lesson = await this.lessons.findOne({
            where: { slug, status, course: { slug: courseSlug, status } },
        })
        return lesson ? toPublicLesson(lesson) : null
    }

    /** The ids of a lesson and its course, only when both are published. */
    findPublicById = async (
        id: number,
    ): Promise<{ id: number; courseId: number } | null> => {
        const status = PublishStatus.PUBLISHED
        const lesson = await this.lessons.findOne({
            where: { id, status, course: { status } },
        })
        return lesson ? { id: lesson.id, courseId: lesson.courseId } : null
    }
}
