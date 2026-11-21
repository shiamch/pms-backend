import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'
import { ExpenseItem } from './expense-item.entity'

/** One spending event (a shopping trip, a bill payment) holding one or more items. */
@Entity({ name: 'expenses' })
export class Expense {
    @PrimaryGeneratedColumn()
    id!: number

    /** The day the money was spent, as `YYYY-MM-DD` in the app time zone. */
    @Index()
    @Column({ type: 'date' })
    spentOn!: string

    @Column({ type: 'varchar', length: 300, nullable: true })
    note!: string | null

    @OneToMany(() => ExpenseItem, (item) => item.expense)
    items?: ExpenseItem[]

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}
