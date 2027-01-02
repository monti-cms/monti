import { type Database, MontiError } from "@monti-cms/core";
import type { Kysely } from "kysely";
import type { AiDatabase } from "./types";

/** 내장 AI 공급자 5종의 서비스 이름. `api_keys.service`가 이 중 하나인 키만 AI 키다. */
export const AI_PROVIDERS = ["openai", "anthropic", "google", "openrouter", "openai-compatible"] as const;

type SettingsDb = Kysely<AiDatabase & Database>;

interface AiSettings {
	keyId: string | null;
	model: string | null;
}

interface UpdateAiSettingsInput {
	keyId?: string | null;
	model?: string | null;
}

/** PostgreSQL 외래 키 제약 위반 오류 코드. */
const FOREIGN_KEY_VIOLATION = "23503";

/** `service`가 내장 AI 공급자 5종 중 하나인지. */
export function isAiProvider(service: string): service is (typeof AI_PROVIDERS)[number] {
	return AI_PROVIDERS.some((provider) => provider === service);
}

/** 설정 행을 돌려줄 모양으로 바꾼다. 키가 비어 있으면(가리키던 키가 지워졌어도) 모델도 비어 있는 것으로 본다. */
function settingsOf(row: { key_id: string | null; model: string | null }): AiSettings {
	return row.key_id === null ? { keyId: null, model: null } : { keyId: row.key_id, model: row.model };
}

/** 사이트 기본 키·모델 1쌍을 조회한다. */
export async function getSettings(db: SettingsDb): Promise<AiSettings> {
	return settingsOf(await db.selectFrom("ai.settings").select(["key_id", "model"]).executeTakeFirstOrThrow());
}

/**
 * 기본 키·모델을 부분 수정한다. 생략한 필드는 그대로 두되, 키를 비우거나 다른 키로 바꾸며 `model`을 생략하면 `model`도 비운다.
 * 결과 키가 비어 있는데 모델이 있거나, 키가 없거나 AI 공급자의 키가 아니면 `BAD_REQUEST`다. 설정 행을 잠가 겹친 수정이 서로의
 * 결과를 덮지 않게 한다.
 */
export async function updateSettings(db: SettingsDb, input: UpdateAiSettingsInput): Promise<AiSettings> {
	return db.transaction().execute(async (tx) => {
		const row = await tx.selectFrom("ai.settings").select(["key_id", "model"]).forUpdate().executeTakeFirstOrThrow();
		const next = merged(settingsOf(row), input);
		if (next.keyId === null && next.model !== null) {
			throw new MontiError("BAD_REQUEST", "기본 키 없이 모델만 정할 수 없습니다");
		}
		if (next.keyId !== null) await checkAiKey(tx, next.keyId);
		await writeSettings(tx, next);
		return next;
	});
}

/** 현재 설정에 `input`을 덮는다. 키가 바뀌었는데 `model`을 생략하면 이전 키의 모델은 남기지 않는다. */
function merged(current: AiSettings, input: UpdateAiSettingsInput): AiSettings {
	const keyId = input.keyId === undefined ? current.keyId : input.keyId;
	const kept = keyId === current.keyId ? current.model : null;
	return { keyId, model: input.model === undefined ? kept : input.model };
}

/** `keyId`가 `api_keys`에 있는 내장 AI 공급자의 키인지 확인한다. 아니면 `BAD_REQUEST`다. */
async function checkAiKey(db: SettingsDb, keyId: string): Promise<void> {
	const key = await db.selectFrom("api_keys").select("service").where("id", "=", keyId).executeTakeFirst();
	if (key === undefined || !isAiProvider(key.service)) {
		throw new MontiError("BAD_REQUEST", "AI 공급자의 저장된 키만 기본 키로 정할 수 있습니다");
	}
}

/** 설정 행을 `settings`로 바꾼다. 확인한 키가 그사이 지워져 외래 키 제약에 걸리면 `BAD_REQUEST`다. */
async function writeSettings(db: SettingsDb, settings: AiSettings): Promise<void> {
	try {
		await db.updateTable("ai.settings").set({ key_id: settings.keyId, model: settings.model }).execute();
	} catch (error) {
		if (Reflect.get(Object(error), "code") === FOREIGN_KEY_VIOLATION) {
			throw new MontiError("BAD_REQUEST", "기본 키로 정하려던 키가 지워졌습니다");
		}
		throw error;
	}
}
