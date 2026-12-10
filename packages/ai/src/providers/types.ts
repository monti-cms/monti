import type { Database, startMonti } from "@monti-cms/core";
import type { Kysely } from "kysely";
import type { AI_PROVIDERS } from "../db/settings";

/** 내장 AI 공급자 4종. */
export type AiProviderId = (typeof AI_PROVIDERS)[number];

/** 공급자 API가 알려 준 모델 하나. `name`은 공급자가 표시 이름을 줄 때만 있다. */
export interface AiModelInfo {
	id: string;
	name?: string;
}

/** 공급자 API로 보내는 요청의 선택 사항. `fetch`를 주지 않으면 전역 `fetch`를 쓴다. */
export interface ProviderRequestOptions {
	fetch?: typeof fetch;
	signal?: AbortSignal;
}

/** `createModel`의 입력: 공급자, 키 원문, 모델 ID. */
export interface CreateModelOptions {
	service: AiProviderId;
	apiKey: string;
	model: string;
	fetch?: typeof fetch;
}

/** `listModels`의 입력: 코어 DB, 키 원문을 꺼낼 `monti`, 조회할 저장된 키 ID. */
export interface ListModelsOptions extends ProviderRequestOptions {
	db: Kysely<Database>;
	monti: Pick<ReturnType<typeof startMonti>, "withStoredKey">;
	keyId: string;
}

/** `storedModel`의 입력: 코어 DB, 키 원문을 꺼낼 `monti`, 저장된 키 ID와 모델 ID. */
export interface StoredModelOptions {
	db: Kysely<Database>;
	monti: Pick<ReturnType<typeof startMonti>, "withStoredKey">;
	keyId: string;
	model: string;
}
