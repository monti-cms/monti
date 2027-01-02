import { tmpdir } from "node:os";
import path from "node:path";
import { coreMigrations, type Database, migrate, startMonti } from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { keyServicesPlugin } from "../__test__/ai";
import { codeOf, createTestDatabase, type TestDatabase } from "../__test__/database";
import { initial } from "./migrations/0001-initial";
import { getSettings, updateSettings } from "./settings";
import type { AiDatabase } from "./types";

let testDb: TestDatabase;
let db: Kysely<AiDatabase & Database>;
let monti: ReturnType<typeof startMonti>;

beforeEach(async () => {
	testDb = await createTestDatabase();
	db = testDb.db as Kysely<AiDatabase & Database>;
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
	await migrate(testDb.db, "@monti-cms/ai", [initial]);
	const dir = tmpdir();
	monti = startMonti({
		db: testDb.db as Kysely<Database>,
		schema: { locales: ["ko"], collections: {} },
		config: { name: "테스트 사이트", plugins: [keyServicesPlugin] },
		schemaFile: path.join(dir, "monti.schema.ts"),
		configFile: path.join(dir, "monti.config.ts"),
		secret: "테스트 암호화 비밀값",
	});
});

afterEach(async () => {
	await testDb.drop();
});

/** `service` 서비스의 키를 저장하고 그 `id`를 돌려준다. */
async function createKey(service: string, name = `${service} 키`): Promise<string> {
	const key = await monti.keys.create({ service, name, secret: `sk-${service}-secret` });
	return key.id;
}

/** `ai.settings` 행의 `key_id`와 `model`. */
async function settingsRow(): Promise<{ key_id: string | null; model: string | null }> {
	return db.selectFrom("ai.settings").select(["key_id", "model"]).executeTakeFirstOrThrow();
}

it("AI-SET-1 초기 설정을 조회하면 키와 모델이 모두 비어 있다", async () => {
	// AI-SET-1.1
	expect(await getSettings(db)).toEqual({ keyId: null, model: null });
});

it("AI-SET-2 유효한 AI 공급자 키와 모델을 기본 설정으로 저장한다", async () => {
	const keyId = await createKey("openai");

	const updated = await updateSettings(db, { keyId, model: "gpt-4o" });

	// AI-SET-2.1
	expect(updated).toEqual({ keyId, model: "gpt-4o" });
	// AI-SET-2.2
	expect(await getSettings(db)).toEqual({ keyId, model: "gpt-4o" });
});

it("AI-SET-3 model만 지정해 수정하면 기존 키는 그대로 유지된다", async () => {
	const keyId = await createKey("openai");
	await updateSettings(db, { keyId, model: "gpt-4o" });

	const updated = await updateSettings(db, { model: "gpt-4o-mini" });

	// AI-SET-3.1
	expect(updated).toEqual({ keyId, model: "gpt-4o-mini" });
	// AI-SET-3.2
	expect(await settingsRow()).toEqual({ key_id: keyId, model: "gpt-4o-mini" });
});

it("AI-SET-4 기본 키를 비우면 저장돼 있던 모델도 함께 비워진다", async () => {
	const keyId = await createKey("openai");
	await updateSettings(db, { keyId, model: "gpt-4o" });

	const updated = await updateSettings(db, { keyId: null });

	// AI-SET-4.1
	expect(updated).toEqual({ keyId: null, model: null });
	// AI-SET-4.2
	expect(await settingsRow()).toEqual({ key_id: null, model: null });
});

it("AI-SET-5 다른 키로 바꾸면서 모델을 생략하면 이전 키의 모델이 비워진다", async () => {
	const firstKeyId = await createKey("openai");
	const secondKeyId = await createKey("anthropic");
	await updateSettings(db, { keyId: firstKeyId, model: "gpt-4o" });

	const updated = await updateSettings(db, { keyId: secondKeyId });

	// AI-SET-5.1
	expect(updated).toEqual({ keyId: secondKeyId, model: null });
	// AI-SET-5.2
	expect(await settingsRow()).toEqual({ key_id: secondKeyId, model: null });
});

it("AI-SET-6 설정이 가리키던 API 키가 삭제된 뒤 설정을 조회하면 모델도 비어 있는 것으로 돌려준다", async () => {
	const keyId = await createKey("openai");
	await updateSettings(db, { keyId, model: "gpt-4o" });
	await monti.keys.delete({ id: keyId });

	// AI-SET-6.1
	expect(await getSettings(db)).toEqual({ keyId: null, model: null });
});

it("AI-SET-7 키가 비어 있는 상태로 모델만 지정하면 설정 변경을 거절한다", async () => {
	const emptyCode = await codeOf(updateSettings(db, { model: "gpt-4o" }));
	const emptyRow = await settingsRow();
	const keyId = await createKey("openai");
	await updateSettings(db, { keyId, model: "gpt-4o-mini" });
	const clearingCode = await codeOf(updateSettings(db, { keyId: null, model: "gpt-4o" }));

	// AI-SET-7.1
	expect([emptyCode, clearingCode]).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// AI-SET-7.2
	expect([emptyRow, await settingsRow()]).toEqual([
		{ key_id: null, model: null },
		{ key_id: keyId, model: "gpt-4o-mini" },
	]);
});

it("AI-SET-8 존재하지 않는 키 ID는 설정할 수 없다", async () => {
	const code = await codeOf(updateSettings(db, { keyId: "없는-키", model: "gpt-4o" }));

	// AI-SET-8.1
	expect(code).toBe("BAD_REQUEST");
	// AI-SET-8.2
	expect((await settingsRow()).key_id).toBeNull();
});

it("AI-SET-9 내장 AI 공급자 4종이 아닌 서비스의 키는 설정할 수 없다", async () => {
	const keyId = await createKey("mail");

	const code = await codeOf(updateSettings(db, { keyId }));

	// AI-SET-9.1
	expect(code).toBe("BAD_REQUEST");
	// AI-SET-9.2
	expect((await settingsRow()).key_id).toBeNull();
});

it("AI-SET-10 설정을 수정하는 동안 대상 키가 검증 직후 동시에 삭제되면 설정 변경을 거절한다", async () => {
	const keyId = await createKey("openai");
	// `ai.settings`를 갱신하는 바로 그 순간 대상 키를 지워, 검증을 통과한 키가 갱신 시점에는 없게 만든다.
	await sql`
		create function public.delete_key_on_settings_update() returns trigger language plpgsql as $$
		begin
			delete from public.api_keys where id = new.key_id;
			return new;
		end
		$$
	`.execute(db);
	await sql`
		create trigger delete_key_on_settings_update before update on ai.settings
		for each row execute function public.delete_key_on_settings_update()
	`.execute(db);

	const code = await codeOf(updateSettings(db, { keyId, model: "gpt-4o" }));

	// AI-SET-10.1
	expect(code).toBe("BAD_REQUEST");
	// AI-SET-10.2
	expect(await settingsRow()).toEqual({ key_id: null, model: null });
});
