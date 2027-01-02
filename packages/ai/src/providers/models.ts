import { type Database, MontiError } from "@monti-cms/core";
import type { LanguageModel } from "ai";
import type { Kysely } from "kysely";
import { z } from "zod";
import { isAiProvider } from "../db/settings";
import { createModel, requestProvider } from "./adapters";
import type { AiModelInfo, AiProviderId, ListModelsOptions, StoredModelOptions } from "./types";

/** `openai`: `data[].id`. */
const openaiModels = z.object({ data: z.array(z.object({ id: z.string() })) });

/** `anthropic`: `data[].{ id, display_name }`. */
const anthropicModels = z.object({ data: z.array(z.object({ id: z.string(), display_name: z.string() })) });

/** `google`: `models[].{ name, displayName? }`. `name`은 `models/` 접두사가 붙은 ID다. */
const googleModels = z.object({
	models: z.array(z.object({ name: z.string(), displayName: z.string().optional() })),
});

/** `openrouter`: `data[].{ id, name }`. */
const openrouterModels = z.object({ data: z.array(z.object({ id: z.string(), name: z.string() })) });

/** `openai-compatible`: `data[].{ id, name? }`. `name`은 일부 공급자만 준다. */
const compatibleModels = z.object({ data: z.array(z.object({ id: z.string(), name: z.string().nullish() })) });

/**
 * 저장된 키 `keyId`의 공급자 API에서 모델 목록을 바로 조회한다(캐시하지 않는다). 키 원문은 `monti.withStoredKey`로만 꺼낸다.
 * 키가 없으면 `NOT_FOUND`, AI 공급자의 키가 아니면 `BAD_REQUEST`다. `signal`이 취소되면 요청을 멈추고 취소 오류를 던진다.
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
	const service = await serviceOf(options.db, options.keyId);
	const { model, fetch, network } = options;
	async function modelWith(apiKey: string, { baseUrl }: { baseUrl: string | null }): Promise<LanguageModel> {
		return createModel({ service, apiKey, baseUrl, model, fetch, network });
	}
	return options.monti.withStoredKey({ id: options.keyId, service }, modelWith);
}

/** 저장된 키 `keyId`의 공급자. 키가 없으면 `NOT_FOUND`, 내장 AI 공급자의 키가 아니면 `BAD_REQUEST`다. */
async function serviceOf(db: Kysely<Database>, keyId: string): Promise<AiProviderId> {
	const key = await db.selectFrom("api_keys").select("service").where("id", "=", keyId).executeTakeFirst();
	if (key === undefined) throw new MontiError("NOT_FOUND", "이 `id`의 키가 없습니다");
	if (!isAiProvider(key.service)) throw new MontiError("BAD_REQUEST", "AI 공급자의 키가 아닙니다");
	return key.service;
}

/** 공급자 형식의 모델 목록 응답 본문을 `AiModelInfo[]`로 바꾼다. */
function modelsOf(service: AiProviderId, body: unknown): AiModelInfo[] {
	switch (service) {
		case "openai":
			return openaiModels.parse(body).data;
		case "anthropic":
			return anthropicModels.parse(body).data.map((model) => ({ id: model.id, name: model.display_name }));
		case "google":
			return googleModels.parse(body).models.map(({ name, displayName }) => {
				const id = name.replace(/^models\//, "");
				return displayName === undefined ? { id } : { id, name: displayName };
			});
		case "openrouter":
			return openrouterModels.parse(body).data;
		case "openai-compatible":
			return compatibleModels.parse(body).data.map(({ id, name }) => (name ? { id, name } : { id }));
	}
}
