import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'

/** Keeps emails lowercase, both when stored and when searched for. */
const lowercase = {
    to: (value: unknown) =>
        typeof value === 'string' ? value.toLowerCase() : value,
    from: (value: string) => value,
}

/** A reader who signed in. Separate from `users`, which is the owner only. */
@Entity({ name: 'students' })
export class Student {
    @PrimaryGeneratedColumn()
    id!: number

    @Index({ unique: true })
    @Column({ type: 'varchar', length: 320, transformer: lowercase })
    email!: string

    @Column({ length: 200 })
    name!: string

    /** As typed at signup; null for students who only used a provider. */
    @Column({ type: 'varchar', length: 100, nullable: true })
    firstName!: string | null

    @Column({ type: 'varchar', length: 100, nullable: true })
    lastName!: string | null

    /** Bcrypt hash; null without a password. Only read when asked for. */
    @Column({ type: 'text', nullable: true, select: false })
    passwordHash?: string | null

    @Column({ type: 'text', nullable: true })
    avatarUrl!: string | null

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}

/** What a student may see of their own account. */
export const publicStudent = ({ name, email, avatarUrl }: Student) => ({
    name,
    email,
    avatarUrl,
})
