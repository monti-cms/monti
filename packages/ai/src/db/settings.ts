import { type Database, MontiError } from "@monti-cms/core";
import type { Kysely } from "kysely";
import type { AiDatabase, AiKeyTarget, AiSettings, UpdateAiSettingsInput } from "./types";

/** 내장 AI 공급자 5종의 서비스 이름. `api_keys.service`가 이 중 하나인 키만 AI 키다. */
export const AI_PROVIDERS = ["openai", "anthropic", "google", "openrouter", "openai-compatible"] as const;

type SettingsDb = Kysely<AiDatabase & Database>;
type ModelTarget = AiKeyTarget & { service: (typeof AI_PROVIDERS)[number] };
interface ModelSelection extends AiSettings {
	target: ModelTarget | null;
}
interface SettingsRow {
	key_id: string | null;
	model: string | null;
	model_service: string | null;
	model_base_url: string | null;
}

/** PostgreSQL 외래 키 제약 위반 오류 코드. */
const FOREIGN_KEY_VIOLATION = "23503";

/** `service`가 내장 AI 공급자 5종 중 하나인지. */
export function isAiProvider(service: string): service is (typeof AI_PROVIDERS)[number] {
	return AI_PROVIDERS.some((provider) => provider === service);
}

const sameTarget = (a: AiKeyTarget | null, b: AiKeyTarget | null): boolean =>
	a?.service === b?.service && a?.baseUrl === b?.baseUrl;

function validTarget(target: AiKeyTarget | null): ModelTarget | null {
	return target !== null && isAiProvider(target.service) ? { ...target, service: target.service } : null;
}

function savedTarget(row: SettingsRow): AiKeyTarget | null {
	return row.model_service === null ? null : { service: row.model_service, baseUrl: row.model_base_url };
}

/** 현재 키가 없거나 비-AI 키면 기본값이 없고, 다른 연결 대상으로 옮긴 키는 모델을 다시 고르기 전까지 쓸 수 없다. */
function selectionOf(row: SettingsRow, key: AiKeyTarget | null): ModelSelection {
	const target = validTarget(key);
	if (row.key_id === null || target === null) return { keyId: null, model: null, target: null };
	const model = sameTarget(savedTarget(row), target) ? row.model : null;
	return { keyId: row.key_id, model, target };
}

/** 기본 설정과 현재 키를 한 문장으로 읽는다. 조회는 저장한 모델의 원래 연결 대상을 변경하지 않는다. */
export async function getModelSelection(db: SettingsDb): Promise<ModelSelection> {
	const row = await db
		.selectFrom("ai.settings as s")
		.leftJoin("api_keys as k", "k.id", "s.key_id")
		.select(["s.key_id", "s.model", "s.model_service", "s.model_base_url", "k.service", "k.base_url"])
		.executeTakeFirstOrThrow();
	const key = row.service === null ? null : { service: row.service, baseUrl: row.base_url };
	return selectionOf(row, key);
}

function settingsOf({ keyId, model }: ModelSelection): AiSettings {
	return { keyId, model };
}

/** 사이트 기본 키·모델 1쌍을 조회한다. */
export async function getSettings(db: SettingsDb): Promise<AiSettings> {
	return settingsOf(await getModelSelection(db));
}

/** 설정 행을 잠가 부분 수정을 직렬화하고, 명시한 모델은 확인한 현재 연결 대상에만 연결한다. */
export async function updateSettings(db: SettingsDb, input: UpdateAiSettingsInput): Promise<AiSettings> {
	return db.transaction().execute(async (tx) => {
		const row = await tx
			.selectFrom("ai.settings")
			.select(["key_id", "model", "model_service", "model_base_url"])
			.forUpdate()
			.executeTakeFirstOrThrow();
		const keyId = input.keyId === undefined ? row.key_id : input.keyId;
		const kept = keyId !== null && keyId === row.key_id;
		const model = input.model === undefined ? (kept ? row.model : null) : input.model;
		if (keyId === null && (model !== null || input.expectedKeyTarget !== undefined)) {
			throw new MontiError("BAD_REQUEST", "기본 키 없이 모델이나 연결 대상을 정할 수 없습니다");
		}
		const key = keyId === null ? null : await checkAiKey(tx, keyId, input.expectedKeyTarget);
		// 모델을 명시한 경우에만 검증한 현재 대상에 연결한다. 모델 생략은 이전 선택을 옮기지 않는다.
		const target = model === null ? null : input.model === undefined ? savedTarget(row) : key;
		const next = {
			key_id: keyId,
			model,
			model_service: target?.service ?? null,
			model_base_url: target?.baseUrl ?? null,
		};
		await writeSettings(tx, next);
		return settingsOf(selectionOf(next, key));
	});
}

/** 현재 연결 대상은 키 원문을 읽지 않고 확인한다. 저장 사이에 키가 다시 바뀌어도 이전 대상에만 모델을 기록한다. */
async function checkAiKey(db: SettingsDb, keyId: string, expected?: AiKeyTarget): Promise<ModelTarget> {
	const row = await db
		.selectFrom("api_keys")
		.select(["service", "base_url"])
		.where("id", "=", keyId)
		.executeTakeFirst();
	const current = row === undefined ? null : { service: row.service, baseUrl: row.base_url };
	if (current !== null && expected !== undefined && !sameTarget(current, expected)) {
		throw new MontiError("CONFLICT", "AI 키의 연결 대상이 변경되었습니다. 모델을 다시 선택하세요");
	}
	const target = validTarget(current);
	if (target === null) throw new MontiError("BAD_REQUEST", "AI 공급자의 저장된 키만 기본 키로 정할 수 있습니다");
	return target;
}

/** 확인한 키가 그사이 지워져 외래 키 제약에 걸리면 `BAD_REQUEST`다. */
async function writeSettings(db: SettingsDb, settings: SettingsRow): Promise<void> {
	try {
		await db.updateTable("ai.settings").set(settings).execute();
	} catch (error) {
		if (Reflect.get(Object(error), "code") === FOREIGN_KEY_VIOLATION) {
			throw new MontiError("BAD_REQUEST", "기본 키로 정하려던 키가 지워졌습니다");
		}
		throw error;
	}
}
