/** Units a product or expense line can be measured in. */
export const UNITS = ['kg', 'g', 'L', 'ml', 'piece', 'dozen', 'packet'] as const

export type Unit = (typeof UNITS)[number]

/** Postgres enum type name, shared by every column that stores a unit. */
export const UNIT_ENUM_NAME = 'expense_unit_enum'
