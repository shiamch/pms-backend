import {
    Column,
    CreateDateColumn,
    DeleteDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'

/** Publish state shared by courses and lessons. */
export const PublishStatus = {
    DRAFT: 'draft',
    PUBLISHED: 'published',
} as const

export type PublishStatus = (typeof PublishStatus)[keyof typeof PublishStatus]

/** Name of the Postgres enum behind every `status` column of this module. */
export const PUBLISH_STATUS_ENUM_NAME = 'publish_status_enum'

/** A text course made of sections and lessons. */
@Entity({ name: 'courses' })
export class Course {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ length: 200 })
    title!: string

    @Index({ unique: true })
    @Column({ length: 220 })
    slug!: string

    @Column({ type: 'text', nullable: true })
    excerpt!: string | null

    /** Markdown. */
    @Column({ type: 'text', nullable: true })
    description!: string | null

    @Column({ type: 'text', nullable: true })
    coverImageUrl!: string | null

    @Index()
    @Column({
        type: 'enum',
        enum: Object.values(PublishStatus),
        enumName: PUBLISH_STATUS_ENUM_NAME,
        default: PublishStatus.DRAFT,
    })
    status!: PublishStatus

    /** Set the first time the course is published. */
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
