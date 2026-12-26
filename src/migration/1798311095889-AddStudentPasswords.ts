import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddStudentPasswords1798311095889 implements MigrationInterface {
    name = 'AddStudentPasswords1798311095889'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "student_email_codes" ("id" SERIAL NOT NULL, "purpose" character varying(10) NOT NULL, "email" character varying(320) NOT NULL, "ticketHash" character varying(64) NOT NULL, "codeHash" character varying(64) NOT NULL, "firstName" character varying(100), "lastName" character varying(100), "passwordHash" text, "attempts" integer NOT NULL DEFAULT '0', "sends" integer NOT NULL DEFAULT '1', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c53627f1ddf6fabb2bc6bace525" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_69192d0482f5eaf7bb706e7b63" ON "student_email_codes"  ("email") `,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_2eb71d811cdcef5b3db559e812" ON "student_email_codes"  ("ticketHash") `,
        )
        await queryRunner.query(
            `ALTER TABLE "students" ADD "firstName" character varying(100)`,
        )
        await queryRunner.query(
            `ALTER TABLE "students" ADD "lastName" character varying(100)`,
        )
        await queryRunner.query(
            `ALTER TABLE "students" ADD "passwordHash" text`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "students" DROP COLUMN "passwordHash"`,
        )
        await queryRunner.query(`ALTER TABLE "students" DROP COLUMN "lastName"`)
        await queryRunner.query(
            `ALTER TABLE "students" DROP COLUMN "firstName"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_2eb71d811cdcef5b3db559e812"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_69192d0482f5eaf7bb706e7b63"`,
        )
        await queryRunner.query(`DROP TABLE "student_email_codes"`)
    }
}
