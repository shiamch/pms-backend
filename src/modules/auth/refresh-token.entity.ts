import {
    Column,
    CreateDateColumn,
    Entity,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'
import { User } from '../users/user.entity'

@Entity({ name: 'refresh_tokens' })
export class RefreshToken {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ type: 'timestamp' })
    expireAt!: Date

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    user!: User

    @UpdateDateColumn()
    updatedAt!: Date

    @CreateDateColumn()
    createdAt!: Date
}
