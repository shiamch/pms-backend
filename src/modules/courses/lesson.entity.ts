import {
    Column,
    CreateDateColumn,
    DeleteDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'
import { CourseSection } from './course-section.entity'
import {
    Course,
    PUBLISH_STATUS_ENUM_NAME,
    PublishStatus,
} from './course.entity'

/** One page of a course. Public only when it and its course are published. */
@Entity({ name: 'lessons' })
@Index(['courseId', 'slug'], { unique: true })
export class Lesson {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    courseId!: number

    @ManyToOne(() => Course, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'courseId' })
    course?: Course

    @Index()
    @Column()
    sectionId!: number

    @ManyToOne(() => CourseSection, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'sectionId' })
    section?: CourseSection

    @Column({ length: 200 })
    title!: string

    @Column({ length: 220 })
    slug!: string

    /** Markdown. */
    @Column({ type: 'text' })
    content!: string

    @Column({ type: 'varchar', length: 20, nullable: true })
    youtubeVideoId!: string | null

    @Column({ type: 'integer' })
    readingMinutes!: number

    @Column({
        type: 'enum',
        enum: Object.values(PublishStatus),
        enumName: PUBLISH_STATUS_ENUM_NAME,
        default: PublishStatus.DRAFT,
    })
    status!: PublishStatus

    @Column({ type: 'integer' })
    position!: number

    /** Set the first time the lesson is published. */
    @Column({ type: 'timestamptz', nullable: true })
    publishedAt!: Date | null

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date

    /** When it was moved to the trash; null while it is live. Normal reads leave trashed rows out. */
    @DeleteDateColumn({ type: 'timestamptz' })
    deletedAt!: Date | null
}
