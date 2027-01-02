import type { Kysely } from "kysely";
import { runMigrationSources } from "./db/migrate";
import type { Database, Migration } from "./db/types";
import type { MontiConfig, Schema } from "./engine/types";
import { builtInSources, type CoreResources, checkProject } from "./project";

interface ProjectMigrationOptions {
	db: Kysely<Database>;
	schema: Schema;
	config: MontiConfig<CoreResources>;
	projectSteps: readonly Migration[];
	dryRun?: boolean;
}

/** CLI 연동 전용 서버 출구. DB 준비와 같은 프로젝트 검사 및 마이그레이션 실행기로 운영 SQL까지 실행한다. */
export async function migrateProject(options: ProjectMigrationOptions): Promise<string[]> {
	const { db, schema, config, projectSteps, dryRun } = options;
	const project = checkProject(schema, config);
	const applied = await runMigrationSources(
		db,
		[...builtInSources(project.plugins), ["project", projectSteps]],
		dryRun,
	);
	return applied.filter(({ source }) => source === "project").map(({ name }) => name);
}
