import { tmpdir } from "node:os";
import path from "node:path";
import { coreMigrations, type Database, migrate, startMonti } from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { keyServicesPlugin } from "../__test__/ai";
import { codeOf, createTestDatabase, type TestDatabase } from "../__test__/database";
import { initial } from "./migrations/0001-initial";
import { modelTarget } from "./migrations/0002-model-target";
import { getSettings, updateSettings } from "./settings";
import type { AiDatabase } from "./types";

let testDb: TestDatabase;
let db: Kysely<AiDatabase & Database>;
let monti: ReturnType<typeof startMonti>;

beforeEach(async () => {
	testDb = await createTestDatabase();
	db = testDb.db as Kysely<AiDatabase & Database>;
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
	await migrate(testDb.db, "@monti-cms/ai", [initial, modelTarget]);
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

it("AI-SET-9 내장 AI 공급자가 아닌 서비스의 키는 설정할 수 없다", async () => {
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

it("AI-SET-11 기본 AI 모델은 고를 때의 공급자와 API 주소에 속한다", async () => {
	const id = await createKey("openai");
	await updateSettings(db, { keyId: id, model: "old-model" });
	await monti.keys.update({ id, name: "이름만 변경" });
	const renamed = await getSettings(db);
	await monti.keys.update({ id, name: "키 교체", secret: "new-key" });
	const rotated = await getSettings(db);
	await monti.keys.update({ id, name: "공급자 변경", service: "anthropic", secret: "new-target" });
	const moved = await getSettings(db);
	const omitted = await updateSettings(db, { keyId: id });
	await monti.keys.update({ id, name: "이전 공급자", service: "openai", secret: "original-target" });
	const restored = await getSettings(db);
	await monti.keys.update({ id, name: "다른 서비스", service: "mail", secret: "mail-key" });
	const nonAi = await getSettings(db);

	const compatible = await monti.keys.create({
		service: "openai-compatible",
		name: "호환",
		secret: "old-key",
		base_url: "https://8.8.8.8/v1/",
	});
	await updateSettings(db, { keyId: compatible.id, model: "compatible-old" });
	await monti.keys.update({ id: compatible.id, name: "같은 주소", base_url: "https://8.8.8.8/v1" });
	const canonical = await getSettings(db);
	await monti.keys.update({
		id: compatible.id,
		name: "다른 주소",
		base_url: "https://1.1.1.1/v1",
		secret: "new-host-key",
	});
	const newAddress = await getSettings(db);
	const chosen = await updateSettings(db, { model: "compatible-new" });
	await monti.keys.update({
		id: compatible.id,
		name: "원래 주소",
		base_url: "https://8.8.8.8/v1",
		secret: "original-host-key",
	});
	const replaced = await getSettings(db);
	await monti.keys.delete({ id: compatible.id });
	const deleted = await getSettings(db);

	// AI-SET-11.1
	expect([renamed, rotated, canonical]).toEqual([
		{ keyId: id, model: "old-model" },
		{ keyId: id, model: "old-model" },
		{ keyId: compatible.id, model: "compatible-old" },
	]);
	// AI-SET-11.2
	expect([moved, nonAi, newAddress, deleted]).toEqual([
		{ keyId: id, model: null },
		{ keyId: null, model: null },
		{ keyId: compatible.id, model: null },
		{ keyId: null, model: null },
	]);
	// AI-SET-11.3
	expect([omitted, restored]).toEqual([
		{ keyId: id, model: null },
		{ keyId: id, model: "old-model" },
	]);
	// AI-SET-11.4
	expect([chosen, replaced]).toEqual([
		{ keyId: compatible.id, model: "compatible-new" },
		{ keyId: compatible.id, model: null },
	]);
});

it("AI-SET-12 검토한 AI 키의 연결 대상이 바뀌면 낡은 모델 선택의 저장을 거절한다", async () => {
	const key = await monti.keys.create({
		service: "openai-compatible",
		name: "호환",
		secret: "old-key",
		base_url: "https://8.8.8.8/v1",
	});
	const target = { service: "openai-compatible", baseUrl: "https://8.8.8.8/v1" };
	const input = { keyId: key.id, model: "first", expectedKeyTarget: target };
	const original = await updateSettings(db, input);
	await monti.keys.update({ id: key.id, name: "다른 주소", base_url: "https://1.1.1.1/v1", secret: "new-key" });
	const before = await settingsRow();
	const error = await updateSettings(db, { ...input, model: "wrong" }).then(
		() => null,
		(error: Error) => error,
	);
	const after = await settingsRow();
	const explicit = await updateSettings(db, { keyId: key.id, model: "new" });
	// AI-SET-12.1
	expect([original, explicit]).toEqual([
		{ keyId: key.id, model: "first" },
		{ keyId: key.id, model: "new" },
	]);
	// AI-SET-12.2
	expect({
		error,
		after,
		safe:
			!String(error).includes("8.8.8.8") && !String(error).includes("1.1.1.1") && !String(error).includes("new-key"),
	}).toMatchObject({ error: { code: "CONFLICT" }, after: before, safe: true });

	// 검증과 설정 행 쓰기의 경계에서 실제 DB 주소를 바꾼다. 새 주소로 모델을 자동 연결하면 안 된다.
	await sql`create function public.move_key_on_settings_update() returns trigger language plpgsql as $$
	begin update public.api_keys set base_url='https://8.8.8.8/v1' where id=new.key_id; return new; end $$`.execute(db);
	await sql`create trigger move_key_on_settings_update before update on ai.settings for each row execute function public.move_key_on_settings_update()`.execute(
		db,
	);
	await updateSettings(db, {
		keyId: key.id,
		model: "reviewed",
		expectedKeyTarget: { service: "openai-compatible", baseUrl: "https://1.1.1.1/v1" },
	});
	// AI-SET-12.3
	expect(await getSettings(db)).toEqual({ keyId: key.id, model: null });
});
