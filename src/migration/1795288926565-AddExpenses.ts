import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddExpenses1795288926565 implements MigrationInterface {
    name = 'AddExpenses1795288926565'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "expense_items" ("id" SERIAL NOT NULL, "expenseId" integer NOT NULL, "productId" integer NOT NULL, "quantity" numeric(10,3) NOT NULL DEFAULT '1', "unit" "public"."expense_unit_enum", "unitPrice" integer, "lineTotal" integer NOT NULL, "note" character varying(200), CONSTRAINT "CHK_expense_items_unit_price" CHECK ("unitPrice" IS NULL OR "unitPrice" >= 0), CONSTRAINT "CHK_expense_items_quantity" CHECK ("quantity" > 0), CONSTRAINT "CHK_expense_items_line_total" CHECK ("lineTotal" > 0), CONSTRAINT "PK_6fd381fa4fa54678572a7aa534d" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_4ef0d3dc92b0892e7583570df1" ON "expense_items"  ("expenseId") `,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_6e1992a4efddcf8493ca34558e" ON "expense_items"  ("productId") `,
        )
        await queryRunner.query(
            `CREATE TABLE "expenses" ("id" SERIAL NOT NULL, "spentOn" date NOT NULL, "note" character varying(300), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_94c3ceb17e3140abc9282c20610" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_ed2bb8fb74ce555834669a04a0" ON "expenses"  ("spentOn") `,
        )
        await queryRunner.query(
            `ALTER TABLE "expense_items" ADD CONSTRAINT "FK_4ef0d3dc92b0892e7583570df13" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "expense_items" ADD CONSTRAINT "FK_6e1992a4efddcf8493ca34558e6" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "expense_items" DROP CONSTRAINT "FK_6e1992a4efddcf8493ca34558e6"`,
        )
        await queryRunner.query(
            `ALTER TABLE "expense_items" DROP CONSTRAINT "FK_4ef0d3dc92b0892e7583570df13"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_ed2bb8fb74ce555834669a04a0"`,
        )
        await queryRunner.query(`DROP TABLE "expenses"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_6e1992a4efddcf8493ca34558e"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_4ef0d3dc92b0892e7583570df1"`,
        )
        await queryRunner.query(`DROP TABLE "expense_items"`)
    }
}
