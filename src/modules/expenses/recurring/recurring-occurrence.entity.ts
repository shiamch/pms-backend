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
} from 'typeorm'
import { ExpenseItem } from '../expenses/expense-item.entity'
import { monthColumnTransformer } from '../shared/month'
import { RecurringExpense } from './recurring-expense.entity'

export const OccurrenceStatus = {
    PAID: 'paid',
    SKIPPED: 'skipped',
} as const

export type OccurrenceStatus =
    (typeof OccurrenceStatus)[keyof typeof OccurrenceStatus]

/**
 * What happened to a recurring expense in one month: paid (linked to the
 * expense line that holds the real amount) or skipped (e.g. no rent while
 * staying in the village). A month with no row is still due.
 */
@Entity({ name: 'recurring_occurrences' })
// One answer per recurring expense per month: it can not be paid twice.
@Unique('UQ_recurring_occurrences_month', ['recurringExpenseId', 'month'])
@Check('CHK_recurring_occurrences_first_day', 'EXTRACT(DAY FROM "month") = 1')
// Paid rows must point to an expense line; skipped rows must not.
@Check(
    'CHK_recurring_occurrences_paid_item',
    `("status" = 'paid') = ("expenseItemId" IS NOT NULL)`,
)
export class RecurringOccurrence {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    recurringExpenseId!: number

    @ManyToOne(() => RecurringExpense, {
        onDelete: 'CASCADE',
        nullable: false,
    })
    @JoinColumn({ name: 'recurringExpenseId' })
    recurringExpense?: RecurringExpense

    /**
     * The month this payment is for, as `YYYY-MM` (stored as its first day).
     * It can differ from the expense date: November's rent paid on 5 Dec.
     */
    @Column({ type: 'date', transformer: monthColumnTransformer })
    month!: string

    @Column({
        type: 'enum',
        enum: Object.values(OccurrenceStatus),
        enumName: 'recurring_occurrence_status_enum',
    })
    status!: OccurrenceStatus

    /**
     * The expense line of the payment. CASCADE: deleting that expense removes
     * this row too, so the month shows as due again.
     */
    @Index({ unique: true })
    @Column({ type: 'integer', nullable: true })
    expenseItemId!: number | null

    @ManyToOne(() => ExpenseItem, { onDelete: 'CASCADE', nullable: true })
    @JoinColumn({ name: 'expenseItemId' })
    expenseItem?: ExpenseItem | null

    @Column({ type: 'varchar', length: 200, nullable: true })
    note!: string | null

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date
}
