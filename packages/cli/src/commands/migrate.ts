import { type Database, missingCollectionRegistrations } from "@monti-cms/core";
import type { Kysely } from "kysely";
import { describeConnection, withDb } from "../boot/connect";
import { loadEnv } from "../boot/env";
import { generateMigration } from "../migrate/files";
import { getMigrationStatus, runMigrations } from "../migrate/runner";
import { type ParsedArgs, rejectUnusedArgs } from "../parse/args";
import { CliError, CliUsageError } from "../parse/error";
import { writeJson } from "./output";
import { loadProject, migrationsDir } from "./project";
import type { CliIo, Command } from "./types";

/** `monti migrate` 뒤에 오는 하위 명령. */
const migrateCommands = new Map<string | undefined, Command>([
	["generate", generate],
	["up", up],
	["status", status],
]);

/** `monti migrate <generate|up|status>`. 하위 명령이 없거나 그 밖의 것이면 사용법 오류다. */
export async function runMigrate(parsed: ParsedArgs, io: CliIo): Promise<void> {
	const command = migrateCommands.get(parsed.positionals[1]);
	if (command === undefined) throw new CliUsageError("migrate 뒤에는 generate, up, status 가운데 하나를 써야 한다");
	await command(parsed, io);
}

/**
 * `migrate generate [name] [--dry-run]`: DB 없이 `_snapshot.json`과 스키마의 차이로 SQL 파일을 만들고 `{ filename, sql }`을
 * 쓴다. `--dry-run`이면 파일을 쓰지 않고 `{ sql }`만 쓴다. 바뀐 것이 없으면 `null`을 쓰고 `stderr`에 알린다. 받지 않는
 * 옵션이나 남는 인자는 프로젝트를 읽기 전에 사용법 오류다.
 */
async function generate(parsed: ParsedArgs, io: CliIo): Promise<void> {
	rejectUnusedArgs(parsed, "migrate generate", { positionals: 3, dryRun: true });
	const { schema } = await loadProject(parsed, io);
	const dir = migrationsDir(parsed, io);
	const generated = await generateMigration({ dir, schema, name: parsed.positionals[2], dryRun: parsed.dryRun });
	if (generated === null) io.stderr("변경 사항이 없다\n");
	writeJson(io, parsed.dryRun && generated !== null ? { sql: generated.sql } : generated);
}

/**
 * `migrate up [--dry-run]`: 아직 적용하지 않은 내장·프로젝트 마이그레이션을 적용하고(`--dry-run`이면 실행해 본 뒤 되돌리고) 그
 * `.sql` 파일 이름을 쓴다. 실행 직전에 서버가 알려 준 대상 DB를 `stderr`에 알린다. 개발 서버 설정은 `runMigrations`가
 * 거절하고, 받지 않는 옵션이나 남는 인자는 DB에 연결하기 전에 사용법 오류다.
 */
async function up(parsed: ParsedArgs, io: CliIo): Promise<void> {
	rejectUnusedArgs(parsed, "migrate up", { positionals: 2, dryRun: true });
	const env = loadEnv(io.cwd, io.env);
	const project = await loadProject(parsed, io);
	const dir = migrationsDir(parsed, io);
	const applied = await withDb(env, async (db) => {
		io.stderr(`대상 DB: ${await migrationTarget(db)}\n`);
		const applied = await runMigrations({ db, project, dir, dryRun: parsed.dryRun });
		if (!parsed.dryRun) await warnMissingRegistrations(db, Object.keys(project.schema.collections), io);
		return applied;
	});
	writeJson(io, applied);
}

/** 마이그레이션의 첫 DB 연결 실패만 실행 전 준비 안내로 바꾼다. 이후 SQL 오류는 그대로 둔다. */
async function migrationTarget(db: Kysely<Database>): Promise<string> {
	try {
		return await describeConnection(db);
	} catch (error) {
		const { code } = Object(error) as { code?: unknown };
		if (code === "3D000")
			throw new CliError(1, "DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다.");
		if (code === "ECONNREFUSED")
			throw new CliError(1, "DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다.");
		throw error;
	}
}

/** 실제 적용은 이미 끝났으므로 확인 실패를 적용 오류로 바꾸지 않는다. */
async function warnMissingRegistrations(db: Kysely<Database>, names: string[], io: CliIo): Promise<void> {
	let missing: string[];
	try {
		missing = await missingCollectionRegistrations(db, names);
	} catch {
		io.stderr(
			"경고: 마이그레이션을 적용했지만 컬렉션 버전 기록을 확인할 수 없다. 운영 SQL 마이그레이션을 확인해야 한다\n",
		);
		return;
	}
	if (missing.length > 0) {
		io.stderr(
			`경고: 컬렉션 ${missing.join(", ")}의 적용된 스키마·버전 기록이 없다. 운영 SQL 마이그레이션을 확인해야 한다\n`,
		);
	}
}

/**
 * `migrate status`: DB를 바꾸지 않고 마이그레이션 폴더의 `.sql` 파일마다 적용됐는지를 쓴다. `--dry-run`과 받지 않는 옵션,
 * 남는 인자는 DB에 연결하기 전에 사용법 오류다.
 */
async function status(parsed: ParsedArgs, io: CliIo): Promise<void> {
	rejectUnusedArgs(parsed, "migrate status", { positionals: 2, dryRun: false });
	const env = loadEnv(io.cwd, io.env);
	const dir = migrationsDir(parsed, io);
	writeJson(io, await withDb(env, (db) => getMigrationStatus({ db, dir })));
}
