import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddCourseTrash1798287559976 implements MigrationInterface {
    name = 'AddCourseTrash1798287559976'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "courses" ADD "deletedAt" TIMESTAMP WITH TIME ZONE`,
        )
        await queryRunner.query(
            `ALTER TABLE "course_sections" ADD "deletedAt" TIMESTAMP WITH TIME ZONE`,
        )
        await queryRunner.query(
            `ALTER TABLE "lessons" ADD "deletedAt" TIMESTAMP WITH TIME ZONE`,
        )
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "lessons" DROP COLUMN "deletedAt"`)
        await queryRunner.query(
            `ALTER TABLE "course_sections" DROP COLUMN "deletedAt"`,
        )
        await queryRunner.query(`ALTER TABLE "courses" DROP COLUMN "deletedAt"`)
    }
}
