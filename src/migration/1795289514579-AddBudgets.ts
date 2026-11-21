import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddBudgets1795289514579 implements MigrationInterface {
    name = 'AddBudgets1795289514579'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "budgets" ("id" SERIAL NOT NULL, "month" date NOT NULL, "categoryId" integer NOT NULL, "amount" integer NOT NULL, "note" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_budgets_month_category" UNIQUE ("month", "categoryId"), CONSTRAINT "CHK_budgets_amount" CHECK ("amount" > 0), CONSTRAINT "CHK_budgets_first_day" CHECK (EXTRACT(DAY FROM "month") = 1), CONSTRAINT "PK_9c8a51748f82387644b773da482" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_3ece6e1292b7a86ba82145775a" ON "budgets"  ("categoryId") `,
        )
        await queryRunner.query(
            `ALTER TABLE "budgets" ADD CONSTRAINT "FK_3ece6e1292b7a86ba82145775a7" FOREIGN KEY ("categoryId") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "budgets" DROP CONSTRAINT "FK_3ece6e1292b7a86ba82145775a7"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_3ece6e1292b7a86ba82145775a"`,
        )
        await queryRunner.query(`DROP TABLE "budgets"`)
    }
}
