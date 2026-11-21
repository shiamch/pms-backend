import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'
import { Product } from '../catalog/product.entity'

/**
 * A cost that comes back every month, like rent or the electricity bill.
 * It is only a reminder: nothing is spent until the owner marks a month
 * as paid (with the real amount) or skipped.
 */
@Entity({ name: 'recurring_expenses' })
@Check('CHK_recurring_expenses_due_day', '"dueDay" BETWEEN 1 AND 31')
export class RecurringExpense {
    @PrimaryGeneratedColumn()
    id!: number

    @Index()
    @Column()
    productId!: number

    // RESTRICT: a product with a recurring expense can not be deleted.
    @ManyToOne(() => Product, { onDelete: 'RESTRICT', nullable: false })
    @JoinColumn({ name: 'productId' })
    product?: Product

    /** Day of the month it is usually paid (1-31). Used for sorting and reminders. */
    @Column({ type: 'smallint' })
    dueDay!: number

    /** Turn off for a longer break (e.g. months in the village) instead of skipping each month. */
    @Column({ default: true })
    isActive!: boolean

    @Column({ type: 'varchar', length: 200, nullable: true })
    note!: string | null

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}
