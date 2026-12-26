import {
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryColumn,
} from 'typeorm'
import { Lesson } from '../courses/lesson.entity'
import { Student } from './student.entity'

/** A lesson a student marked as complete. */
@Entity({ name: 'lesson_completions' })
export class LessonCompletion {
    @PrimaryColumn()
    studentId!: number

    @ManyToOne(() => Student, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'studentId' })
    student?: Student

    @Index()
    @PrimaryColumn()
    lessonId!: number

    @ManyToOne(() => Lesson, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'lessonId' })
    lesson?: Lesson

    @CreateDateColumn({ type: 'timestamptz' })
    completedAt!: Date
}
