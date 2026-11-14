import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'

export const BlogStatus = {
    DRAFT: 'draft',
    PUBLISHED: 'published',
} as const

export type BlogStatus = (typeof BlogStatus)[keyof typeof BlogStatus]

@Entity({ name: 'blogs' })
export class Blog {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ length: 200 })
    title!: string

    @Index({ unique: true })
    @Column({ length: 220 })
    slug!: string

    @Column({ type: 'text', nullable: true })
    excerpt!: string | null

    @Column({ type: 'text' })
    content!: string

    @Index()
    @Column({
        type: 'enum',
        enum: Object.values(BlogStatus),
        default: BlogStatus.DRAFT,
    })
    status!: BlogStatus

    /** Set the first time the post is published. */
    @Column({ type: 'timestamptz', nullable: true })
    publishedAt!: Date | null

    @CreateDateColumn()
    createdAt!: Date

    @UpdateDateColumn()
    updatedAt!: Date
}
