import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agente de relatórios (fase 1): o registo de cada execução e os limites
 * diários, que ficam nos parâmetros do sistema para se ajustarem sem deploy.
 * O limite por empresa só passa a contar quando os clientes tiverem acesso.
 */
export class AddReportRun1787400000000 implements MigrationInterface {
  name = 'AddReportRun1787400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "report_run_status_enum" AS ENUM ('RUNNING', 'DONE', 'FAILED', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "report_run" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "company_id" uuid,
        "prompt" text NOT NULL,
        "status" "report_run_status_enum" NOT NULL,
        "tool_calls" jsonb NOT NULL DEFAULT '[]',
        "datasets" jsonb NOT NULL DEFAULT '{}',
        "title" character varying(200),
        "spec" jsonb,
        "report" jsonb,
        "model" character varying(100) NOT NULL,
        "input_tokens" integer NOT NULL DEFAULT 0,
        "output_tokens" integer NOT NULL DEFAULT 0,
        "cache_read_tokens" integer NOT NULL DEFAULT 0,
        "duration_ms" integer NOT NULL DEFAULT 0,
        "error" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_report_run" PRIMARY KEY ("id"),
        CONSTRAINT "FK_report_run_user" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_report_run_user_created" ON "report_run" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_report_run_company_created" ON "report_run" ("company_id", "created_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "system_parameter" ADD "report_agent_daily_limit_per_user" integer NOT NULL DEFAULT 20`,
    );
    await queryRunner.query(
      `ALTER TABLE "system_parameter" ADD "report_agent_daily_limit_per_company" integer NOT NULL DEFAULT 100`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "system_parameter" DROP COLUMN "report_agent_daily_limit_per_company"`,
    );
    await queryRunner.query(
      `ALTER TABLE "system_parameter" DROP COLUMN "report_agent_daily_limit_per_user"`,
    );
    await queryRunner.query(`DROP INDEX "IDX_report_run_company_created"`);
    await queryRunner.query(`DROP INDEX "IDX_report_run_user_created"`);
    await queryRunner.query(`DROP TABLE "report_run"`);
    await queryRunner.query(`DROP TYPE "report_run_status_enum"`);
  }
}
