import { randomUUID } from "node:crypto";
import { coreMigrations, type Database, migrate } from "@monti-cms/core";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
	aiColumnTypesOf,
	aiTables,
	codeOf,
	createTestDatabase,
	recordedMigrations,
	searchPath,
	type TestDatabase,
} from "../../__test__/database";
import type { AiDatabase } from "../types";
import { initial } from "./0001-initial";

let testDb: TestDatabase;
let db: Kysely<AiDatabase & Database>;

beforeEach(async () => {
	testDb = await createTestDatabase();
	db = testDb.db as Kysely<AiDatabase & Database>;
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
});

afterEach(async () => {
	await testDb.drop();
});

async function migrateAi(): Promise<void> {
	await migrate(testDb.db, "@monti-cms/ai", [initial]);
}

/** 대화 하나를 만들고 그 `id`를 돌려준다. */
async function insertConversation(): Promise<string> {
	const id = randomUUID();
	await db.insertInto("ai.conversations").values({ id }).execute();
	return id;
}

/** 대화에 `position`번째 사용자 메시지를 넣는다. */
async function insertMessage(conversationId: string, position: number): Promise<void> {
	await db
		.insertInto("ai.messages")
		.values({ id: randomUUID(), conversation_id: conversationId, position, role: "user", parts: "[]" })
		.execute();
}

it("AI-SCH-1 첫 마이그레이션이 ai 스키마에 3개 고정 테이블과 기본 설정 행을 만든다", async () => {
	const before = await searchPath(testDb.db);

	await migrateAi();

	// AI-SCH-1.1
	expect(await aiTables(testDb.db)).toEqual(["conversations", "messages", "settings"]);
	// AI-SCH-1.2
	expect(await aiColumnTypesOf(testDb.db, "settings")).toEqual({
		id: "boolean",
		key_id: "text",
		model: "text",
		instructions: "text",
	});
	// AI-SCH-1.3
	expect(await aiColumnTypesOf(testDb.db, "conversations")).toEqual({
		id: "uuid",
		title: "text",
		created_at: "timestamp with time zone",
		updated_at: "timestamp with time zone",
	});
	// AI-SCH-1.4
	expect(await aiColumnTypesOf(testDb.db, "messages")).toEqual({
		id: "uuid",
		conversation_id: "uuid",
		position: "integer",
		role: "text",
		parts: "jsonb",
		created_at: "timestamp with time zone",
	});
	// AI-SCH-1.5
	expect(await db.selectFrom("ai.settings").selectAll().execute()).toEqual([
		{ id: true, key_id: null, model: null, instructions: "" },
	]);
	// AI-SCH-1.6
	expect(await searchPath(testDb.db)).toBe(before);
	// AI-SCH-1.7
	expect(await recordedMigrations(testDb.db)).toContainEqual(["@monti-cms/ai", "0001-initial"]);
});

it("AI-SCH-2 저장된 API 키를 지우면 설정의 키 선택이 비워진다", async () => {
	await migrateAi();
	await db
		.insertInto("api_keys")
		.values({ id: "openai-main", service: "openai", name: "OpenAI", secret: "암호문", last4: "abcd" })
		.execute();
	await db.updateTable("ai.settings").set({ key_id: "openai-main", model: "gpt-test" }).execute();

	await db.deleteFrom("api_keys").where("id", "=", "openai-main").execute();

	// AI-SCH-2.1
	expect(await db.selectFrom("ai.settings").select("key_id").executeTakeFirst()).toEqual({ key_id: null });
});

it("AI-SCH-3 대화를 지우면 그 대화의 메시지도 함께 지워진다", async () => {
	await migrateAi();
	const first = await insertConversation();
	const second = await insertConversation();
	await insertMessage(first, 0);
	await insertMessage(second, 0);

	await db.deleteFrom("ai.conversations").where("id", "=", first).execute();

	// AI-SCH-3.1
	expect(await db.selectFrom("ai.messages").select("conversation_id").execute()).toEqual([{ conversation_id: second }]);
});

it("AI-SCH-4 설정 행은 하나만 저장할 수 있다", async () => {
	await migrateAi();

	const code = await codeOf(db.insertInto("ai.settings").values({ id: false }).execute());

	// AI-SCH-4.1
	expect(code).toBe("23505");
	// AI-SCH-4.2
	expect(await db.selectFrom("ai.settings").select("id").execute()).toHaveLength(1);
});

it("AI-SCH-5 같은 대화 안에 같은 순번의 메시지를 두 번 저장할 수 없다", async () => {
	await migrateAi();
	const conversation = await insertConversation();
	await insertMessage(conversation, 0);

	// AI-SCH-5.1
	expect(await codeOf(insertMessage(conversation, 0))).toBe("23505");
});
