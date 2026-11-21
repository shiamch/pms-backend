import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm'
import { UNIT_ENUM_NAME, UNITS, type Unit } from '../shared/units'
import { ExpenseCategory } from './expense-category.entity'

/**
 * Anything money is spent on: "চাল", "ডিম", but also "বাসা ভাড়া" or "রিকশা ভাড়া".
 * Every expense line points to one, so spending can be tracked per item over time.
 */
@Entity({ name: 'products' })
export class Product {
    @PrimaryGeneratedColumn()
    id!: number

    @Column({ length: 100, unique: true })
    name!: string

    @Index()
    @Column()
    categoryId!: number

    // RESTRICT: a category that still has products can not be deleted.
    @ManyToOne(() => ExpenseCategory, { onDelete: 'RESTRICT', nullable: false })
    @JoinColumn({ name: 'categoryId' })
    category?: ExpenseCategory

    /** Unit pre-filled when this product is added to an expense. Null for rent, bills etc. */
    @Column({
        type: 'enum',
        enum: UNITS,
        enumName: UNIT_ENUM_NAME,
        nullable: true,
    })
    defaultUnit!: Unit | null

    /** Inactive products are hidden from autocomplete but keep their history. */
    @Column({ default: true })
    isActive!: boolean

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date
}
