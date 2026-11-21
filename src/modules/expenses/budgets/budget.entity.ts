import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm'
import { ExpenseCategory } from '../catalog/expense-category.entity'
import { monthColumnTransformer } from '../shared/month'

/**
 * Spending limit of one category for one month, in poisha. The month's total
 * budget is the sum of its rows. Each month keeps its own rows, so changing
 * December's budget never rewrites October's history.
 */
@Entity({ name: 'budgets' })
@Unique('UQ_budgets_month_category', ['month', 'categoryId'])
@Check('CHK_budgets_first_day', 'EXTRACT(DAY FROM "month") = 1')
@Check('CHK_budgets_amount', '"amount" > 0')
export class Budget {
    @PrimaryGeneratedColumn()
    id!: number

    /** `YYYY-MM`, stored as the first day of the month. */
    @Column({ type: 'date', transformer: monthColumnTransformer })
    month!: string

    // Indexed for the RESTRICT check when a category is deleted.
    @Index()
    @Column()
    categoryId!: number

    // RESTRICT: a category with budgets can not be deleted.
    @ManyToOne(() => ExpenseCategory, { onDelete: 'RESTRICT', nullable: false })
    @JoinColumn({ name: 'categoryId' })
    category?: ExpenseCategory

    @Column({ type: 'integer' })
    amount!: number

    @Column({ type: 'varchar', length: 200, nullable: true })
    note!: string | null

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}
