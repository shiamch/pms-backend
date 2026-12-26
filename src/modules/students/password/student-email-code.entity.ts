import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm'

/** What an emailed code is for. */
export type CodePurpose = 'signup' | 'reset'

/**
 * A signup or password reset that waits for its emailed code. The student is
 * only created or changed after the code is entered.
 */
@Entity({ name: 'student_email_codes' })
export class StudentEmailCode {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ type: 'varchar', length: 10 })
    purpose!: CodePurpose

    /** Lowercase. */
    @Index()
    @Column({ type: 'varchar', length: 320 })
    email!: string

    /** SHA-256 of the cookie of the browser that asked, hex encoded. */
    @Index({ unique: true })
    @Column({ type: 'varchar', length: 64 })
    ticketHash!: string

    /** SHA-256 of ticket and code, so the table alone cannot be searched. */
    @Column({ type: 'varchar', length: 64 })
    codeHash!: string

    @Column({ type: 'varchar', length: 100, nullable: true })
    firstName!: string | null

    @Column({ type: 'varchar', length: 100, nullable: true })
    lastName!: string | null

    @Column({ type: 'text', nullable: true })
    passwordHash!: string | null

    /** Codes entered, right or wrong. */
    @Column({ type: 'int', default: 0 })
    attempts!: number

    /** Mails asked for, including the first. */
    @Column({ type: 'int', default: 1 })
    sends!: number

    @Column({ type: 'timestamptz' })
    expiresAt!: Date

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date
}
