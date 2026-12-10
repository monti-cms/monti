import type { Database } from "@monti-cms/core";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { startTestMonti } from "./__test__/ai";
import { codeOf, createTestDatabase, type TestDatabase } from "./__test__/database";
import { type FakeLlm, startFakeLlm } from "./__test__/fake-llm";
import { ai, startAi } from "./index";

let testDb: TestDatabase;
let fake: FakeLlm;

beforeEach(async () => {
	testDb = await createTestDatabase();
	fake = await startFakeLlm();
	fake.routeGlobalFetch();
});

afterEach(async () => {
	await fake.close();
	await testDb.drop();
});

it("AI-INI-1 ai() 플러그인을 등록한 엔진에서 startAi로 AI 엔진을 시작한다", async () => {
	const monti = await startTestMonti(testDb, [ai()]);

	const started = await startAi({ db: testDb.db as Kysely<Database>, monti });
	const checks = [];
	for (const service of ["openai", "anthropic", "google", "openrouter"]) {
		checks.push(await monti.keys.check({ service, secret: `sk-${service}-check` }));
	}

	// AI-INI-1.1
	expect(Object.keys(started).sort()).toEqual(["complete", "conversations", "models", "run", "settings"]);
	// AI-INI-1.2
	expect(checks).toEqual([{ ok: true }, { ok: true }, { ok: true }, { ok: true }]);
});

it("AI-INI-2 ai() 플러그인이 등록되지 않은 엔진에서는 시작할 수 없다", async () => {
	const monti = await startTestMonti(testDb, []);

	// AI-INI-2.1
	expect(await codeOf(startAi({ db: testDb.db as Kysely<Database>, monti }))).toBe("BAD_REQUEST");
});

it("AI-INI-3 ai({ exclude })에 명세에 없는 작업 이름이 있으면 시작 시 거절한다", async () => {
	const monti = await startTestMonti(testDb, [ai({ exclude: ["entries.nonexistent"] })]);

	// AI-INI-3.1
	expect(await codeOf(startAi({ db: testDb.db as Kysely<Database>, monti }))).toBe("BAD_REQUEST");
});
