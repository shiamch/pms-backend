import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddExpenseCatalog1795288628326 implements MigrationInterface {
    name = 'AddExpenseCatalog1795288628326'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "expense_categories" ("id" SERIAL NOT NULL, "name" character varying(50) NOT NULL, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_6bdb3db95dd955d3c701e935426" UNIQUE ("name"), CONSTRAINT "PK_d0ef31e189d9523461215b62775" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE TYPE "public"."expense_unit_enum" AS ENUM('kg', 'g', 'L', 'ml', 'piece', 'dozen', 'packet')`,
        )
        await queryRunner.query(
            `CREATE TABLE "products" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "categoryId" integer NOT NULL, "defaultUnit" "public"."expense_unit_enum", "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4c9fb58de893725258746385e16" UNIQUE ("name"), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_ff56834e735fa78a15d0cf2192" ON "products"  ("categoryId") `,
        )
        await queryRunner.query(
            `ALTER TABLE "products" ADD CONSTRAINT "FK_ff56834e735fa78a15d0cf21926" FOREIGN KEY ("categoryId") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "products" DROP CONSTRAINT "FK_ff56834e735fa78a15d0cf21926"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_ff56834e735fa78a15d0cf2192"`,
        )
        await queryRunner.query(`DROP TABLE "products"`)
        await queryRunner.query(`DROP TYPE "public"."expense_unit_enum"`)
        await queryRunner.query(`DROP TABLE "expense_categories"`)
    }
}
