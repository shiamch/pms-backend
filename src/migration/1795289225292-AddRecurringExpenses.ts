import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddRecurringExpenses1795289225292 implements MigrationInterface {
    name = 'AddRecurringExpenses1795289225292'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "recurring_expenses" ("id" SERIAL NOT NULL, "productId" integer NOT NULL, "dueDay" smallint NOT NULL, "isActive" boolean NOT NULL DEFAULT true, "note" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_recurring_expenses_due_day" CHECK ("dueDay" BETWEEN 1 AND 31), CONSTRAINT "PK_592b47923f3bdb6035439182e66" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_5854f82bc926259192ef5beb16" ON "recurring_expenses"  ("productId") `,
        )
        await queryRunner.query(
            `CREATE TYPE "public"."recurring_occurrence_status_enum" AS ENUM('paid', 'skipped')`,
        )
        await queryRunner.query(
            `CREATE TABLE "recurring_occurrences" ("id" SERIAL NOT NULL, "recurringExpenseId" integer NOT NULL, "month" date NOT NULL, "status" "public"."recurring_occurrence_status_enum" NOT NULL, "expenseItemId" integer, "note" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_recurring_occurrences_month" UNIQUE ("recurringExpenseId", "month"), CONSTRAINT "CHK_recurring_occurrences_paid_item" CHECK (("status" = 'paid') = ("expenseItemId" IS NOT NULL)), CONSTRAINT "CHK_recurring_occurrences_first_day" CHECK (EXTRACT(DAY FROM "month") = 1), CONSTRAINT "PK_ca687d25f0b9d1b0a886a3e3969" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_ebd3a4c87f5adfacff59d9e58d" ON "recurring_occurrences"  ("expenseItemId") `,
        )
        await queryRunner.query(
            `ALTER TABLE "recurring_expenses" ADD CONSTRAINT "FK_5854f82bc926259192ef5beb160" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "FK_81a4712832f9e95c874d0fc3220" FOREIGN KEY ("recurringExpenseId") REFERENCES "recurring_expenses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "FK_ebd3a4c87f5adfacff59d9e58de" FOREIGN KEY ("expenseItemId") REFERENCES "expense_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "recurring_occurrences" DROP CONSTRAINT "FK_ebd3a4c87f5adfacff59d9e58de"`,
        )
        await queryRunner.query(
            `ALTER TABLE "recurring_occurrences" DROP CONSTRAINT "FK_81a4712832f9e95c874d0fc3220"`,
        )
        await queryRunner.query(
            `ALTER TABLE "recurring_expenses" DROP CONSTRAINT "FK_5854f82bc926259192ef5beb160"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_ebd3a4c87f5adfacff59d9e58d"`,
        )
        await queryRunner.query(`DROP TABLE "recurring_occurrences"`)
        await queryRunner.query(
            `DROP TYPE "public"."recurring_occurrence_status_enum"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_5854f82bc926259192ef5beb16"`,
        )
        await queryRunner.query(`DROP TABLE "recurring_expenses"`)
    }
}
