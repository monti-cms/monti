import { randomUUID } from "node:crypto";
import { coreMigrations, type Database, migrate } from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { expect, it } from "vitest";
import { createTestDatabase, recordedMigrations, searchPath } from "../../__test__/database";
import type { AiDatabase } from "../types";
import { initial } from "./0001-initial";
import { modelTarget } from "./0002-model-target";

it("AI-SCH-6 기존 기본 AI 모델의 연결 대상을 보존하는 마이그레이션을 적용한다", async () => {
	const cases = [
		{ service: "openai", baseUrl: null, model: "old-model", deleted: false, binding: ["openai", null] },
		// 이전 공급자를 알 수 없으므로 이미 저장된 모델 ID를 추측해 지우지 않는다.
		{ service: "anthropic", baseUrl: null, model: "gpt-4o", deleted: false, binding: ["anthropic", null] },
		{
			service: "openai-compatible",
			baseUrl: "https://api.example.com/v1",
			model: "old-model",
			deleted: false,
			binding: ["openai-compatible", "https://api.example.com/v1"],
		},
		{ service: "openai", baseUrl: null, model: null, deleted: false, binding: [null, null] },
		{ service: "openai", baseUrl: null, model: "old-model", deleted: true, binding: [null, null] },
		{ service: "mail", baseUrl: null, model: "old-model", deleted: false, binding: [null, null] },
	];
	const preserved = [];
	const bindings = [];
	const migrations = [];
	const fixture = await createTestDatabase();
	const db = fixture.db as Kysely<Database & AiDatabase>;
	try {
		await migrate(fixture.db, "@monti-cms/core", coreMigrations);
		for (const scenario of cases) {
			await migrate(fixture.db, "@monti-cms/ai", [initial]);
			await db
				.insertInto("api_keys")
				.values({
					id: "old-key",
					service: scenario.service,
					base_url: scenario.baseUrl,
					name: "키",
					secret: "암호문",
					last4: "abcd",
				})
				.execute();
			await db.updateTable("ai.settings").set({ key_id: "old-key", model: scenario.model }).execute();
			if (scenario.deleted) await db.deleteFrom("api_keys").where("id", "=", "old-key").execute();
			const conversationId = randomUUID();
			await db.insertInto("ai.conversations").values({ id: conversationId, title: "기존 대화" }).execute();
			await db
				.insertInto("ai.messages")
				.values({ id: randomUUID(), conversation_id: conversationId, position: 0, role: "user", parts: "[]" })
				.execute();
			const settings = () => db.selectFrom("ai.settings").select(["key_id", "model"]).executeTakeFirstOrThrow();
			const conversation = () => db.selectFrom("ai.conversations").selectAll().execute();
			const messages = () => db.selectFrom("ai.messages").selectAll().execute();
			const previous = await Promise.all([settings(), conversation(), messages()]);
			const path = await searchPath(fixture.db);
			const before = (await recordedMigrations(fixture.db))
				.filter(([source]) => source === "@monti-cms/ai")
				.map(([, name]) => name);
			await migrate(fixture.db, "@monti-cms/ai", [initial, modelTarget]);
			await migrate(fixture.db, "@monti-cms/ai", [initial, modelTarget]);
			preserved.push({ before: previous, after: await Promise.all([settings(), conversation(), messages()]) });
			const row = await db
				.selectFrom("ai.settings")
				.select(["model_service", "model_base_url"])
				.executeTakeFirstOrThrow();
			bindings.push([row.model_service, row.model_base_url]);
			migrations.push({
				before,
				samePath: (await searchPath(fixture.db)) === path,
				recorded: (await recordedMigrations(fixture.db)).filter(
					([source, name]) => source === "@monti-cms/ai" && name === "0002-model-target",
				).length,
			});
			// 같은 빈 AI 스키마에서 다음 경우의 실제 마이그레이션을 다시 실행한다. Core는 그대로 둔다.
			await db.schema.dropSchema("ai").cascade().execute();
			await sql`delete from migrations where source = ${"@monti-cms/ai"}`.execute(db);
			await db.deleteFrom("api_keys").where("id", "=", "old-key").execute();
		}
	} finally {
		await fixture.drop();
	}
	// AI-SCH-6.1
	expect(preserved.map(({ after }) => after)).toEqual(preserved.map(({ before }) => before));
	// AI-SCH-6.2
	expect(bindings).toEqual(cases.map(({ binding }) => binding));
	// AI-SCH-6.3
	expect(migrations).toEqual(cases.map(() => ({ before: ["0001-initial"], samePath: true, recorded: 1 })));
});
