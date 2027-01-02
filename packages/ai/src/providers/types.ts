import type { Database, startMonti } from "@monti-cms/core";
import type { Kysely } from "kysely";
import type { AI_PROVIDERS } from "../db/settings";
import type { AiKeyTarget } from "../db/types";
import type { Network } from "./public-fetch";

/** 내장 AI 공급자 5종. */
export type AiProviderId = (typeof AI_PROVIDERS)[number];

/** 공급자 API가 알려 준 모델 하나. `name`은 공급자가 표시 이름을 줄 때만 있다. */
export interface AiModelInfo {
	id: string;
	name?: string;
}

/**
 * 요청을 보내는 길. 주지 않으면 공식 주소로는 전역 `fetch`를, 사용자가 적은 주소(`openai-compatible`)로는 검증한 IP로만 연결하는
 * `createPublicFetch`를 쓴다. `network`는 사용자가 적은 주소에만 쓴다.
 */
interface TransportOptions {
	fetch?: typeof fetch;
	network?: Network;
}

/** 공급자 API로 보내는 요청의 선택 사항. `baseUrl`은 `openai-compatible` 키의 주소이고, 다른 공급자는 쓰지 않는다. */
export interface ProviderRequestOptions extends TransportOptions {
	baseUrl?: string | null;
	signal?: AbortSignal;
	/** 요청을 시작해 응답 본문을 다 받기까지의 제한 시간. 주지 않으면 15초다. */
	timeoutMs?: number;
}

/** `createModel`의 입력: 공급자, 키 원문, 모델 ID. `openai-compatible`이면 `baseUrl`이 있어야 하고, 다른 공급자는 쓰지 않는다. */
export interface CreateModelOptions extends TransportOptions {
	service: AiProviderId;
	apiKey: string;
	baseUrl?: string | null;
	model: string;
}

/** `listModels`의 입력: 코어 DB, 키 원문을 꺼낼 `monti`, 조회할 저장된 키 ID. */
export interface ListModelsOptions extends Omit<ProviderRequestOptions, "baseUrl"> {
	db: Kysely<Database>;
	monti: Pick<ReturnType<typeof startMonti>, "withStoredKey">;
	keyId: string;
}

/** `storedModel`의 입력: 코어 DB, 키 원문을 꺼낼 `monti`, 저장된 키 ID와 모델 ID. */
export interface StoredModelOptions extends TransportOptions {
	db: Kysely<Database>;
	monti: Pick<ReturnType<typeof startMonti>, "withStoredKey">;
	keyId: string;
	model: string;
	/** 기본 모델을 고를 때 확인한 연결 대상. 명시적 실행에서는 생략한다. */
	target?: AiKeyTarget & { service: AiProviderId };
}
