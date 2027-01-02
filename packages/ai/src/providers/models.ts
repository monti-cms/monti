import { type Database, MontiError } from "@monti-cms/core";
import type { LanguageModel } from "ai";
import type { Kysely } from "kysely";
import { isAiProvider } from "../db/settings";
import { createModel, requestProvider } from "./adapters";
import { modelsOf } from "./model-list";
import type { AiModelInfo, AiProviderId, ListModelsOptions, StoredModelOptions } from "./types";

/**
 * 저장된 키 `keyId`의 공급자 API에서 모델 목록을 바로 조회한다(캐시하지 않는다). 키 원문은 `monti.withStoredKey`로만 꺼낸다.
 * 키가 없으면 `NOT_FOUND`, AI 공급자의 키가 아니면 `BAD_REQUEST`다. 공급자가 제한 시간 안에 답을 마치지 않으면 실패한다.
 * `signal`이 취소되면 요청을 멈추고 취소 오류를 던진다.
 */
export async function listModels(options: ListModelsOptions): Promise<AiModelInfo[]> {
	const service = await serviceOf(options.db, options.keyId);
	async function fetchModels(secret: string, { baseUrl }: { baseUrl: string | null }): Promise<AiModelInfo[]> {
		return modelsOf(service, await requestProvider(service, secret, "/models", { ...options, baseUrl }));
	}
	return options.monti.withStoredKey({ id: options.keyId, service }, fetchModels);
}

/**
 * 저장된 키 `keyId`로 부르는 `model` 언어 모델. 키 원문은 `monti.withStoredKey`로만 꺼낸다. 키가 없으면 `NOT_FOUND`, AI 공급자의
 * 키가 아니거나 `openai-compatible` 키에 쓸 수 있는 주소가 없으면 `BAD_REQUEST`다.
 */
export async function storedModel(options: StoredModelOptions): Promise<LanguageModel> {
	const { model, fetch, network, target } = options;
	const service = target?.service ?? (await serviceOf(options.db, options.keyId));
	async function modelWith(apiKey: string, { baseUrl }: { baseUrl: string | null }): Promise<LanguageModel> {
		if (target !== undefined && target.baseUrl !== baseUrl) throw changedTarget();
		return createModel({ service, apiKey, baseUrl, model, fetch, network });
	}
	try {
		return await options.monti.withStoredKey({ id: options.keyId, service }, modelWith);
	} catch (error) {
		if (
			target !== undefined &&
			error instanceof MontiError &&
			(error.code === "BAD_REQUEST" || error.code === "NOT_FOUND")
		)
			throw changedTarget();
		throw error;
	}
}

function changedTarget(): MontiError {
	return new MontiError("BAD_REQUEST", "기본 AI 키와 모델을 다시 설정해야 합니다");
}

/** 저장된 키 `keyId`의 공급자. 키가 없으면 `NOT_FOUND`, 내장 AI 공급자의 키가 아니면 `BAD_REQUEST`다. */
async function serviceOf(db: Kysely<Database>, keyId: string): Promise<AiProviderId> {
	const key = await db.selectFrom("api_keys").select("service").where("id", "=", keyId).executeTakeFirst();
	if (key === undefined) throw new MontiError("NOT_FOUND", "이 `id`의 키가 없습니다");
	if (!isAiProvider(key.service)) throw new MontiError("BAD_REQUEST", "AI 공급자의 키가 아닙니다");
	return key.service;
}
