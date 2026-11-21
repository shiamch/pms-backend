import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'

/** A group of products, e.g. "বাজার", "বিল", "যাতায়াত". Budgets are set per category. */
@Entity({ name: 'expense_categories' })
export class ExpenseCategory {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ length: 50, unique: true })
    name!: string

    /** Inactive categories are hidden from pickers but keep their history. */
    @Column({ default: true })
    isActive!: boolean

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}
