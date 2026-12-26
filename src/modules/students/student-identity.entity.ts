import {
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm'
import { Student } from './student.entity'

/** An account at a sign-in provider that belongs to a student. */
@Entity({ name: 'student_identities' })
@Index(['provider', 'providerUserId'], { unique: true })
export class StudentIdentity {
    @PrimaryGeneratedColumn()
    id!: number

    @Index()
    @Column()
    studentId!: number

    @ManyToOne(() => Student, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'studentId' })
    student?: Student

    /** For example `google`. */
    @Column({ type: 'varchar', length: 20 })
    provider!: string

    @Column({ type: 'varchar', length: 255 })
    providerUserId!: string
}
