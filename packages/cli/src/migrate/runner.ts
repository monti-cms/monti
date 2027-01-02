import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Database, Migration, MigrationDb, MontiConfig, Schema } from "@monti-cms/core";
import { migrateProject } from "@monti-cms/core/migrate-project";
import { type Kysely, sql } from "kysely";
import { CliError } from "../parse/error";
import { listMigrationFiles, needsVersionMigration } from "./files";

/** 사용자 프로젝트의 `.sql` 마이그레이션을 `migrations` 테이블에 기록하는 출처. */
const projectSource = "project";

/** 부팅이 불러온 프로젝트: 설정·스키마 파일의 `default` export와 두 파일의 절대 경로. `startMonti`에 그대로 넘긴다. */
export interface LoadedProject {
	config: MontiConfig;
	schema: Schema;
	configFile: string;
	schemaFile: string;
}

/** `runMigrations`에 넘기는 것. `dir`은 프로젝트의 마이그레이션 폴더다. */
interface RunOptions {
	db: Kysely<Database>;
	project: LoadedProject;
	dir: string;
	dryRun?: boolean;
}

/** `getMigrationStatus`에 넘기는 것. */
interface StatusOptions {
	db: Kysely<Database>;
	dir: string;
}

/** 프로젝트 `.sql` 파일 하나가 적용됐는지. */
interface MigrationStatus {
	name: string;
	applied: boolean;
}

/**
 * 운영 DB에 마이그레이션을 적용한다: 코어의 공용 프로젝트 검사와 실행기로 core·플러그인 단계를 실행한 뒤, `dir`의 `.sql` 파일
 * 가운데 아직 적용하지 않은 것을 이름순으로 `"project"` 출처로 실행하고 그 파일 이름을 돌려준다. 실패한 파일은 롤백하고
 * 오류를 던지며, 앞 파일은 남고 뒤 파일은 실행하지 않는다. `dryRun`이면 같은 단계를 한 트랜잭션에서 실행해 보고 되돌린다.
 * 개발 서버 설정(`config.dev: true`)이면 DB를 건드리지 않고 실행 오류다.
 */
export async function runMigrations(options: RunOptions): Promise<string[]> {
	if (options.project.config.dev === true) {
		throw new CliError(1, "개발 서버 설정(dev: true)으로는 운영 마이그레이션을 적용할 수 없다");
	}
	if (await needsVersionMigration(options.dir)) {
		throw new CliError(
			1,
			"기존 컬렉션에 글 버전 저장용 SQL이 필요하다. monti migrate generate --dry-run으로 확인한 뒤 monti migrate generate로 생성해야 한다.",
		);
	}
	const { db, project, dir, dryRun } = options;
	const projectSteps = await readPendingSqlSteps(db, dir);
	return migrateProject({ db, schema: project.schema, config: project.config, projectSteps, dryRun });
}

/** `dir`의 `.sql` 파일마다 `"project"` 출처로 적용됐는지를 이름순으로 돌려준다. DB는 읽기만 한다. */
export async function getMigrationStatus({ db, dir }: StatusOptions): Promise<MigrationStatus[]> {
	const ran = await ranNames(db, projectSource);
	return (await listMigrationFiles(dir)).map((name) => ({ name, applied: ran.has(name) }));
}

/**
 * `dir`의 `.sql` 파일 가운데 `"project"` 출처로 아직 적용하지 않은 것만 읽어 이름순으로 실행 단계로 만든다. `migrations`
 * 테이블이 아직 없으면(아무것도 적용하지 않은 DB) 모든 파일이 대상이다. DB를 바꾸기 전에 부른다. 이미 적용한 파일은 다시
 * 실행하지 않으므로 읽지 않는다.
 */
async function readPendingSqlSteps(db: Kysely<Database>, dir: string): Promise<Migration[]> {
	const ran = await ranNames(db, projectSource);
	const pending = (await listMigrationFiles(dir)).filter((name) => !ran.has(name));
	return Promise.all(pending.map(async (name) => sqlStep(name, await readFile(path.join(dir, name), "utf8"))));
}

/** 이름이 `name`이고, `text`의 SQL을 바인딩 없이 그대로(여러 문장이어도 한 번에) 실행하는 단계. */
function sqlStep(name: string, text: string): Migration {
	async function up(db: MigrationDb): Promise<void> {
		await sql.raw(text).execute(db);
	}
	return { name, up };
}

/** `source` 출처로 `migrations`에 기록된 단계 이름. 테이블이 아직 없으면(아무것도 적용하지 않은 DB) 만들지 않고 비어 있다. */
async function ranNames(db: Kysely<Database>, source: string): Promise<Set<string>> {
	const { rows } = await sql<{ found: boolean }>`select to_regclass('migrations') is not null as found`.execute(db);
	if (!rows[0].found) return new Set();
	const ran = await sql<{ name: string }>`select name from migrations where source = ${source}`.execute(db);
	return new Set(ran.rows.map((row) => row.name));
}
