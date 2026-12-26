import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddCourses1798273029051 implements MigrationInterface {
    name = 'AddCourses1798273029051'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."publish_status_enum" AS ENUM('draft', 'published')`,
        )
        await queryRunner.query(
            `CREATE TABLE "courses" ("id" SERIAL NOT NULL, "title" character varying(200) NOT NULL, "slug" character varying(220) NOT NULL, "excerpt" text, "description" text, "coverImageUrl" text, "status" "public"."publish_status_enum" NOT NULL DEFAULT 'draft', "publishedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3f70a487cc718ad8eda4e6d58c9" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_a3bb2d01cfa0f95bc5e034e1b7" ON "courses"  ("slug") `,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_889f2701163f86b2faf62a6247" ON "courses"  ("status") `,
        )
        await queryRunner.query(
            `CREATE TABLE "course_sections" ("id" SERIAL NOT NULL, "courseId" integer NOT NULL, "title" character varying(200) NOT NULL, "position" integer NOT NULL, CONSTRAINT "PK_03086ef0602f2721612a5ce610d" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_86cf0cbf22034eea0ec79ab7ab" ON "course_sections"  ("courseId") `,
        )
        await queryRunner.query(
            `CREATE TABLE "lessons" ("id" SERIAL NOT NULL, "courseId" integer NOT NULL, "sectionId" integer NOT NULL, "title" character varying(200) NOT NULL, "slug" character varying(220) NOT NULL, "content" text NOT NULL, "youtubeVideoId" character varying(20), "readingMinutes" integer NOT NULL, "status" "public"."publish_status_enum" NOT NULL DEFAULT 'draft', "position" integer NOT NULL, "publishedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9b9a8d455cac672d262d7275730" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_6dc4890fa16a7a866b6144f492" ON "lessons"  ("sectionId") `,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_ef7d1cd146f184f86cbf9260db" ON "lessons"  ("courseId", "slug") `,
        )
        await queryRunner.query(
            `ALTER TABLE "course_sections" ADD CONSTRAINT "FK_86cf0cbf22034eea0ec79ab7ab3" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "lessons" ADD CONSTRAINT "FK_1a9ff2409a84c76560ae8a92590" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "lessons" ADD CONSTRAINT "FK_6dc4890fa16a7a866b6144f4929" FOREIGN KEY ("sectionId") REFERENCES "course_sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "lessons" DROP CONSTRAINT "FK_6dc4890fa16a7a866b6144f4929"`,
        )
        await queryRunner.query(
            `ALTER TABLE "lessons" DROP CONSTRAINT "FK_1a9ff2409a84c76560ae8a92590"`,
        )
        await queryRunner.query(
            `ALTER TABLE "course_sections" DROP CONSTRAINT "FK_86cf0cbf22034eea0ec79ab7ab3"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_ef7d1cd146f184f86cbf9260db"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_6dc4890fa16a7a866b6144f492"`,
        )
        await queryRunner.query(`DROP TABLE "lessons"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_86cf0cbf22034eea0ec79ab7ab"`,
        )
        await queryRunner.query(`DROP TABLE "course_sections"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_889f2701163f86b2faf62a6247"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_a3bb2d01cfa0f95bc5e034e1b7"`,
        )
        await queryRunner.query(`DROP TABLE "courses"`)
        await queryRunner.query(`DROP TYPE "public"."publish_status_enum"`)
    }
}
