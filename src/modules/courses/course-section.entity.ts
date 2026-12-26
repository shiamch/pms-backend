import {
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm'
import { Course } from './course.entity'

/** A titled group of lessons inside a course. */
@Entity({ name: 'course_sections' })
export class CourseSection {
    @PrimaryGeneratedColumn()
    id!: number

    @Index()
    @Column()
    courseId!: number

    @ManyToOne(() => Course, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'courseId' })
    course?: Course

    @Column({ length: 200 })
    title!: string

    @Column({ type: 'integer' })
    position!: number
}
