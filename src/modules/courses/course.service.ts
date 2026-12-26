import { Brackets, DataSource, EntityManager, Not } from 'typeorm'
import { Paginated, PaginationQuery } from '../../common/types'
import { uniqueSlug } from '../../common/uniqueSlug'
import { CourseSection } from './course-section.entity'
import { Course, PublishStatus } from './course.entity'
import { assertExpectedVersion, ExpectedVersion } from './expected-version'
import { Lesson } from './lesson.entity'
import { lockCourse } from './lock-course'

export interface CreateCourseInput {
    title: string
    slug?: string
    excerpt?: string | null
    description?: string | null
    coverImageUrl?: string | null
    status?: PublishStatus
}

export type UpdateCourseInput = Partial<CreateCourseInput> & ExpectedVersion

export interface ListCoursesQuery extends PaginationQuery {
    q?: string
    status?: PublishStatus
}

/** `publicOnly` hides every draft course and lesson. */
export interface Visibility {
    publicOnly: boolean
}

interface LessonStats {
    lessonCount: number
    totalMinutes: number
}

/** A course as shown in lists: no description. */
export interface CourseSummary extends LessonStats {
    id: number
    title: string
    slug: string
    excerpt: string | null
    coverImageUrl: string | null
    status: PublishStatus
    publishedAt: Date | null
    createdAt: Date
    updatedAt: Date
}

export interface OutlineLesson {
    id: number
    title: string
    slug: string
    readingMinutes: number
    status: PublishStatus
    position: number
    hasVideo: boolean
}

export interface OutlineSection {
    id: number
    title: string
    position: number
    lessons: OutlineLesson[]
}

export type CourseDetail = CourseSummary & {
    description: string | null
    sections: OutlineSection[]
}

const NO_LESSONS: LessonStats = { lessonCount: 0, totalMinutes: 0 }

const SUMMARY_COLUMNS = [
    'id',
    'title',
    'slug',
    'excerpt',
    'coverImageUrl',
    'status',
    'publishedAt',
    'createdAt',
    'updatedAt',
].map((column) => `course.${column}`)

/** Picks the summary fields, so nothing else of the entity leaks into lists. */
const toSummary = (course: Course, stats: LessonStats): CourseSummary => ({
    id: course.id,
    title: course.title,
    slug: course.slug,
    excerpt: course.excerpt,
    coverImageUrl: course.coverImageUrl,
    status: course.status,
    publishedAt: course.publishedAt,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    ...stats,
})

const toOutlineLesson = (lesson: Lesson): OutlineLesson => ({
    id: lesson.id,
    title: lesson.title,
    slug: lesson.slug,
    readingMinutes: lesson.readingMinutes,
    status: lesson.status,
    position: lesson.position,
    hasVideo: lesson.youtubeVideoId !== null,
})

/** Returns a slug based on `source` that no other course uses. */
const courseSlug = (
    manager: EntityManager,
    source: string,
    excludeId?: number,
) =>
    uniqueSlug(source, 'course', (slug) =>
        manager.getRepository(Course).exists({
            where: { slug, ...(excludeId ? { id: Not(excludeId) } : {}) },
        }),
    )

export class CourseService {
    constructor(private readonly dataSource: DataSource) {}

    private get courses() {
        return this.dataSource.getRepository(Course)
    }

    /** Lesson count and reading minutes per course, computed in SQL. */
    private lessonStats = async (
        courseIds: number[],
        { publicOnly }: Visibility,
    ) => {
        if (courseIds.length === 0) return new Map<number, LessonStats>()

        const query = this.dataSource
            .getRepository(Lesson)
            .createQueryBuilder('lesson')
            .select('lesson.courseId', 'courseId')
            .addSelect('COUNT(*)::int', 'lessonCount')
            .addSelect('SUM(lesson.readingMinutes)::int', 'totalMinutes')
            .where('lesson.courseId IN (:...courseIds)', { courseIds })
            .groupBy('lesson.courseId')
        if (publicOnly) {
            query.andWhere('lesson.status = :status', {
                status: PublishStatus.PUBLISHED,
            })
        }

        const rows = await query.getRawMany<
            LessonStats & { courseId: number }
        >()
        return new Map(
            rows.map(({ courseId, ...stats }) => [courseId, stats] as const),
        )
    }

    /**
     * Sections with their lessons, without lesson content. Public outlines
     * leave out draft lessons and the sections that end up empty.
     */
    private outline = async (
        courseId: number,
        { publicOnly }: Visibility,
    ): Promise<OutlineSection[]> => {
        const sections = await this.dataSource
            .getRepository(CourseSection)
            .find({
                where: { courseId },
                order: { position: 'ASC', id: 'ASC' },
            })
        const lessons = await this.dataSource.getRepository(Lesson).find({
            select: {
                id: true,
                sectionId: true,
                title: true,
                slug: true,
                readingMinutes: true,
                status: true,
                position: true,
                youtubeVideoId: true,
            },
            where: {
                courseId,
                ...(publicOnly ? { status: PublishStatus.PUBLISHED } : {}),
            },
            order: { position: 'ASC', id: 'ASC' },
        })

        const outline = sections.map(({ id, title, position }) => ({
            id,
            title,
            position,
            lessons: lessons
                .filter((lesson) => lesson.sectionId === id)
                .map(toOutlineLesson),
        }))
        if (!publicOnly) return outline
        return outline.filter((section) => section.lessons.length > 0)
    }

    private toDetail = async (
        course: Course,
        visibility: Visibility,
    ): Promise<CourseDetail> => {
        const stats = await this.lessonStats([course.id], visibility)
        return {
            ...toSummary(course, stats.get(course.id) ?? NO_LESSONS),
            description: course.description,
            sections: await this.outline(course.id, visibility),
        }
    }

    /** Creates a course, a draft unless `status` says otherwise. */
    create = async (input: CreateCourseInput): Promise<CourseDetail> => {
        const status = input.status ?? PublishStatus.DRAFT
        const course = await this.courses.save(
            this.courses.create({
                title: input.title,
                slug: await courseSlug(
                    this.dataSource.manager,
                    input.slug ?? input.title,
                ),
                excerpt: input.excerpt ?? null,
                description: input.description ?? null,
                coverImageUrl: input.coverImageUrl ?? null,
                status,
                publishedAt:
                    status === PublishStatus.PUBLISHED ? new Date() : null,
            }),
        )
        return this.toDetail(course, { publicOnly: false })
    }

    /**
     * Updates a course. Returns null if it does not exist. Throws 409 if it is
     * no longer the version named by `expectedUpdatedAt`.
     */
    update = async (
        id: number,
        input: UpdateCourseInput,
    ): Promise<CourseDetail | null> => {
        const { slug, expectedUpdatedAt, ...changes } = input
        const saved = await this.dataSource.transaction(async (manager) => {
            const course = await lockCourse(manager, id)
            if (!course) return null
            assertExpectedVersion(course, expectedUpdatedAt)

            if (slug !== undefined && slug !== course.slug) {
                course.slug = await courseSlug(manager, slug, id)
            }
            const courses = manager.getRepository(Course)
            // Omitted fields are absent from `changes`; `null` clears a field.
            courses.merge(course, changes)
            if (
                course.status === PublishStatus.PUBLISHED &&
                !course.publishedAt
            ) {
                course.publishedAt = new Date()
            }
            return courses.save(course)
        })
        return saved && this.toDetail(saved, { publicOnly: false })
    }

    /** Lists courses, published ones by publish date and the rest newest first. */
    list = async (
        { currentPage, perPage, q, status }: ListCoursesQuery,
        visibility: Visibility,
    ): Promise<Paginated<CourseSummary>> => {
        const wanted = visibility.publicOnly ? PublishStatus.PUBLISHED : status
        const query = this.courses
            .createQueryBuilder('course')
            .select(SUMMARY_COLUMNS)

        if (wanted) {
            query.andWhere('course.status = :status', { status: wanted })
        }
        if (q) {
            query.andWhere(
                new Brackets((qb) => {
                    qb.where('course.title ILIKE :q', { q: `%${q}%` }).orWhere(
                        'course.excerpt ILIKE :q',
                        { q: `%${q}%` },
                    )
                }),
            )
        }

        const [courses, total] = await query
            .orderBy(
                wanted === PublishStatus.PUBLISHED
                    ? 'course.publishedAt'
                    : 'course.createdAt',
                'DESC',
            )
            .addOrderBy('course.id', 'DESC')
            .skip((currentPage - 1) * perPage)
            .take(perPage)
            .getManyAndCount()

        const stats = await this.lessonStats(
            courses.map((course) => course.id),
            visibility,
        )
        const data = courses.map((course) =>
            toSummary(course, stats.get(course.id) ?? NO_LESSONS),
        )
        return { data, total, currentPage, perPage }
    }

    /** Admin view of a course with its full outline, or null. */
    findDetailById = async (id: number): Promise<CourseDetail | null> => {
        const course = await this.courses.findOneBy({ id })
        if (!course) return null
        return this.toDetail(course, { publicOnly: false })
    }

    /** Visitor view of a published course, or null. */
    findPublishedDetailBySlug = async (
        slug: string,
    ): Promise<CourseDetail | null> => {
        const course = await this.courses.findOneBy({
            slug,
            status: PublishStatus.PUBLISHED,
        })
        if (!course) return null
        return this.toDetail(course, { publicOnly: true })
    }

    /** Deletes a course with its sections and lessons. True if it existed. */
    delete = async (id: number) => {
        const result = await this.courses.delete({ id })
        return (result.affected ?? 0) > 0
    }
}
