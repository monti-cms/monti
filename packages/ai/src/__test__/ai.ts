import { tmpdir } from "node:os";
import path from "node:path";
import { type Database, migrateMonti, type Plugin, type Schema, startMonti } from "@monti-cms/core";
import type { UIMessage, UIMessageChunk } from "ai";
import type { Kysely } from "kysely";
import type { AiDatabase } from "../db/types";
import { startAi } from "../run/start";
import type { MontiAi } from "../run/types";
import { createTestDatabase, type TestDatabase } from "./database";
import { type FakeLlm, startFakeLlm } from "./fake-llm";

/** 시작한 AI 엔진과 그 아래의 테스트 DB·코어 엔진·LLM 대역. */
export interface AiTest {
	db: Kysely<AiDatabase & Database>;
	monti: ReturnType<typeof startMonti>;
	ai: MontiAi;
	fake: FakeLlm;
	/** `service` 서비스의 키를 `secret`으로 저장하고 그 `id`를 돌려준다. */
	createKey(service: string, secret?: string): Promise<string>;
	/** 같은 DB에서 개발 동기화로 바뀐 스키마를 적용하고 새 Core를 연다. */
	reopen(schema: Schema): Promise<ReturnType<typeof startMonti>>;
	/** `openai` 키를 저장하고 `model`과 함께 기본 설정으로 정한 뒤 그 키의 `id`를 돌려준다. */
	useDefault(model?: string): Promise<string>;
	close(): Promise<void>;
}

/** AI 공급자가 아닌 키 서비스 `mail`을 등록하는 플러그인. */
export const mailPlugin: Plugin = { name: "mail", keyServices: [{ service: "mail", check: async () => {} }] };

/** 엔진 없이 DB와 공급자만 보는 테스트가 쓰는 플러그인: 내장 공급자 5종과 `mail`을 확인 없이 등록한다. */
export const keyServicesPlugin: Plugin = {
	name: "key-services",
	keyServices: ["openai", "anthropic", "google", "openrouter", "openai-compatible", "mail"].map((service) => ({
		service,
		...(service === "openai-compatible" ? { baseUrl: true } : {}),
		check: async () => {},
	})),
};

/** 테스트 DB에 코어와 `plugins`의 마이그레이션을 적용하고 시작한 `monti`. */
export async function startTestMonti(
	testDb: TestDatabase,
	plugins: Plugin[],
	schema: Schema = { locales: ["ko"], collections: {} },
) {
	const db = testDb.db as Kysely<Database>;
	const config = { name: "테스트 사이트", plugins };
	await migrateMonti({ db, schema, config: { ...config, dev: true } });
	const dir = tmpdir();
	const schemaFile = path.join(dir, "monti.schema.ts");
	const configFile = path.join(dir, "monti.config.ts");
	return startMonti({ db, schema, config, schemaFile, configFile, secret: "테스트 암호화 비밀값" });
}

/** 빈 테스트 DB에 `plugins`(맨 앞이 `ai()`)로 시작한 AI 엔진. 전역 `fetch`는 LLM 대역으로 간다. */
export async function startAiTest(plugins: Plugin[], schema?: Schema): Promise<AiTest> {
	const testDb = await createTestDatabase();
	const fake = await startFakeLlm();
	fake.routeGlobalFetch();
	const monti = await startTestMonti(testDb, plugins, schema);
	const ai = await startAi({ db: testDb.db as Kysely<Database>, monti });
	async function createKey(service: string, secret = `sk-${service}-secret`): Promise<string> {
		return (await monti.keys.create({ service, name: `${service} 키`, secret })).id;
	}
	async function useDefault(model = "gpt-4o"): Promise<string> {
		const keyId = await createKey("openai");
		await ai.settings.update({ keyId, model });
		return keyId;
	}
	async function close(): Promise<void> {
		await fake.close();
		await testDb.drop();
	}
	return {
		db: testDb.db as Kysely<AiDatabase & Database>,
		monti,
		ai,
		fake,
		createKey,
		useDefault,
		close,
		reopen: (schema) => startTestMonti(testDb, plugins, schema),
	};
}

/** 스트림을 끝까지 읽어 청크들을 돌려준다. */
export async function readAll(stream: ReadableStream<UIMessageChunk>): Promise<UIMessageChunk[]> {
	const chunks: UIMessageChunk[] = [];
	for await (const chunk of stream) chunks.push(chunk);
	return chunks;
}

/** 메시지들의 도구 파트(`tool-` 로 시작하는 파트)들. */
export function toolParts(messages: UIMessage[]): { type: string; state: string; approval?: { id: string } }[] {
	return messages.flatMap((message) =>
		message.parts.flatMap((part) => (part.type.startsWith("tool-") ? [part as { type: string; state: string }] : [])),
	);
}

/** `ai` 스키마 테이블의 행 수. */
export async function countRows(db: Kysely<AiDatabase & Database>, table: "ai.conversations" | "ai.messages") {
	const row = await db
		.selectFrom(table)
		.select((eb) => eb.fn.countAll<string>().as("count"))
		.executeTakeFirstOrThrow();
	return Number(row.count);
}
