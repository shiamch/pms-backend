import {
    Check,
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm'
import { Product } from '../catalog/product.entity'
import { UNIT_ENUM_NAME, UNITS, type Unit } from '../shared/units'
import { Expense } from './expense.entity'

/** Postgres returns NUMERIC as a string; read it back as a JS number. */
const numericToNumber = {
    to: (value: number) => value,
    from: (value: string | null) => (value === null ? null : Number(value)),
}

/** One line of an expense, e.g. "চাল, 5 kg, ৳75/kg, paid ৳375". Money is in poisha. */
@Entity({ name: 'expense_items' })
@Check('CHK_expense_items_line_total', '"lineTotal" > 0')
@Check('CHK_expense_items_quantity', '"quantity" > 0')
@Check(
    'CHK_expense_items_unit_price',
    '"unitPrice" IS NULL OR "unitPrice" >= 0',
)
export class ExpenseItem {
    @PrimaryGeneratedColumn()
    id!: number

    @Index()
    @Column()
    expenseId!: number

    @ManyToOne(() => Expense, (expense) => expense.items, {
        onDelete: 'CASCADE',
        nullable: false,
    })
    @JoinColumn({ name: 'expenseId' })
    expense?: Expense

    @Index()
    @Column()
    productId!: number

    // RESTRICT: a product used in an expense can not be deleted.
    @ManyToOne(() => Product, { onDelete: 'RESTRICT', nullable: false })
    @JoinColumn({ name: 'productId' })
    product?: Product

    /** 1.5 kg, 0.25 kg, 12 pieces. 1 for things without a quantity, like rent. */
    @Column({
        type: 'numeric',
        precision: 10,
        scale: 3,
        default: 1,
        transformer: numericToNumber,
    })
    quantity!: number

    @Column({
        type: 'enum',
        enum: UNITS,
        enumName: UNIT_ENUM_NAME,
        nullable: true,
    })
    unit!: Unit | null

    /** Price per unit in poisha, for reference only. Null for rent, bills etc. */
    @Column({ type: 'integer', nullable: true })
    unitPrice!: number | null

    /**
     * What was actually paid for this line, in poisha. Stored instead of
     * quantity × unitPrice because the real amount is often bargained down.
     */
    @Column({ type: 'integer' })
    lineTotal!: number

    @Column({ type: 'varchar', length: 200, nullable: true })
    note!: string | null
}
