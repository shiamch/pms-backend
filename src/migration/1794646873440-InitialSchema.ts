import { MigrationInterface, QueryRunner } from 'typeorm'

export class InitialSchema1794646873440 implements MigrationInterface {
    name = 'InitialSchema1794646873440'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "users" ("id" SERIAL NOT NULL, "firstName" character varying NOT NULL, "lastName" character varying NOT NULL, "email" character varying NOT NULL, "password" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE TABLE "refresh_tokens" ("id" SERIAL NOT NULL, "expireAt" TIMESTAMP NOT NULL, "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "userId" integer, CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE TYPE "public"."blogs_status_enum" AS ENUM('draft', 'published')`,
        )
        await queryRunner.query(
            `CREATE TABLE "blogs" ("id" SERIAL NOT NULL, "title" character varying(200) NOT NULL, "slug" character varying(220) NOT NULL, "excerpt" text, "content" text NOT NULL, "status" "public"."blogs_status_enum" NOT NULL DEFAULT 'draft', "publishedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e113335f11c926da929a625f118" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_7b18faaddd461656ff66f32e2d" ON "blogs"  ("slug") `,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_55d52365907068ea6cc68cd607" ON "blogs"  ("status") `,
        )
        await queryRunner.query(
            `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_610102b60fea1455310ccd299de" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_610102b60fea1455310ccd299de"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_55d52365907068ea6cc68cd607"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_7b18faaddd461656ff66f32e2d"`,
        )
        await queryRunner.query(`DROP TABLE "blogs"`)
        await queryRunner.query(`DROP TYPE "public"."blogs_status_enum"`)
        await queryRunner.query(`DROP TABLE "refresh_tokens"`)
        await queryRunner.query(`DROP TABLE "users"`)
    }
}
