import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm'
import { Student } from './student.entity'

/** A signed in browser of a student. Only the hash of its token is stored. */
@Entity({ name: 'student_sessions' })
export class StudentSession {
    @PrimaryGeneratedColumn()
    id!: number

    @Index()
    @Column()
    studentId!: number

    @ManyToOne(() => Student, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'studentId' })
    student?: Student

    /** SHA-256 of the cookie token, hex encoded. */
    @Index({ unique: true })
    @Column({ type: 'varchar', length: 64 })
    tokenHash!: string

    @Column({ type: 'timestamptz' })
    expiresAt!: Date

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date
}
