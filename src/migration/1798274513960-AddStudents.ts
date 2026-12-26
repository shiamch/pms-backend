import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddStudents1798274513960 implements MigrationInterface {
    name = 'AddStudents1798274513960'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "students" ("id" SERIAL NOT NULL, "email" character varying(320) NOT NULL, "name" character varying(200) NOT NULL, "avatarUrl" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7d7f07271ad4ce999880713f05e" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_25985d58c714a4a427ced57507" ON "students"  ("email") `,
        )
        await queryRunner.query(
            `CREATE TABLE "student_identities" ("id" SERIAL NOT NULL, "studentId" integer NOT NULL, "provider" character varying(20) NOT NULL, "providerUserId" character varying(255) NOT NULL, CONSTRAINT "PK_59d54d7ebc39d4ad3e703b31e51" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_839898ea1e07a29f3655bfefb0" ON "student_identities"  ("studentId") `,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_d19b2c007d50f5100960dc12f1" ON "student_identities"  ("provider", "providerUserId") `,
        )
        await queryRunner.query(
            `CREATE TABLE "student_sessions" ("id" SERIAL NOT NULL, "studentId" integer NOT NULL, "tokenHash" character varying(64) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3f0c322e7875b91e00e846e87d6" PRIMARY KEY ("id"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_8a3e2989f41a54add961f99ed9" ON "student_sessions"  ("studentId") `,
        )
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_20492f27aff22e0d0c3cab40a5" ON "student_sessions"  ("tokenHash") `,
        )
        await queryRunner.query(
            `CREATE TABLE "lesson_completions" ("studentId" integer NOT NULL, "lessonId" integer NOT NULL, "completedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4d99984aa87e37ada721d0d254e" PRIMARY KEY ("studentId", "lessonId"))`,
        )
        await queryRunner.query(
            `CREATE INDEX "IDX_5241b14081904537154f16b15d" ON "lesson_completions"  ("lessonId") `,
        )
        await queryRunner.query(
            `ALTER TABLE "student_identities" ADD CONSTRAINT "FK_839898ea1e07a29f3655bfefb01" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "student_sessions" ADD CONSTRAINT "FK_8a3e2989f41a54add961f99ed91" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "lesson_completions" ADD CONSTRAINT "FK_0f31fd34708d42ea2da96f5e4be" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
        await queryRunner.query(
            `ALTER TABLE "lesson_completions" ADD CONSTRAINT "FK_5241b14081904537154f16b15dc" FOREIGN KEY ("lessonId") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "lesson_completions" DROP CONSTRAINT "FK_5241b14081904537154f16b15dc"`,
        )
        await queryRunner.query(
            `ALTER TABLE "lesson_completions" DROP CONSTRAINT "FK_0f31fd34708d42ea2da96f5e4be"`,
        )
        await queryRunner.query(
            `ALTER TABLE "student_sessions" DROP CONSTRAINT "FK_8a3e2989f41a54add961f99ed91"`,
        )
        await queryRunner.query(
            `ALTER TABLE "student_identities" DROP CONSTRAINT "FK_839898ea1e07a29f3655bfefb01"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_5241b14081904537154f16b15d"`,
        )
        await queryRunner.query(`DROP TABLE "lesson_completions"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_20492f27aff22e0d0c3cab40a5"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_8a3e2989f41a54add961f99ed9"`,
        )
        await queryRunner.query(`DROP TABLE "student_sessions"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_d19b2c007d50f5100960dc12f1"`,
        )
        await queryRunner.query(
            `DROP INDEX "public"."IDX_839898ea1e07a29f3655bfefb0"`,
        )
        await queryRunner.query(`DROP TABLE "student_identities"`)
        await queryRunner.query(
            `DROP INDEX "public"."IDX_25985d58c714a4a427ced57507"`,
        )
        await queryRunner.query(`DROP TABLE "students"`)
    }
}
