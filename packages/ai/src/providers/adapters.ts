import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { type KeyCheckContext, type KeyServiceDefinition, MontiError } from "@monti-cms/core";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import { AI_PROVIDERS } from "../db/settings";
import { safeBaseUrl } from "./guard";
import { modelsOf } from "./model-list";
import { createPublicFetch, type Network } from "./public-fetch";
import type { AiProviderId, CreateModelOptions, ProviderRequestOptions } from "./types";

/**
 * 공급자마다의 공식 API 주소. SDK가 `OPENAI_BASE_URL`·`ANTHROPIC_BASE_URL` 같은 환경 변수를 읽지 않도록 언제나 이 주소를
 * 명시해 넘긴다.
 */
const BASE_URLS: Record<Exclude<AiProviderId, "openai-compatible">, string> = {
	openai: "https://api.openai.com/v1",
	anthropic: "https://api.anthropic.com/v1",
	google: "https://generativelanguage.googleapis.com/v1beta",
	openrouter: "https://openrouter.ai/api/v1",
};

/** 관리자 화면에 보여 주는 공급자 이름. */
const LABELS: Record<AiProviderId, string> = {
	openai: "OpenAI",
	anthropic: "Anthropic",
	google: "Google",
	openrouter: "OpenRouter",
	"openai-compatible": "OpenAI 호환",
};

/** 키 연결 확인에 쓰는 경로: 키가 맞을 때만 `2xx`로 답하는 가벼운 `GET` 경로. */
const CHECK_PATHS: Record<AiProviderId, string> = {
	openai: "/models",
	anthropic: "/models",
	google: "/models",
	openrouter: "/key",
	"openai-compatible": "/models",
};

/** 키 연결 확인과 모델 목록 조회의 기본 제한 시간. 오래 이어지는 답변(`createModel`)에는 걸지 않는다. */
const REQUEST_TIMEOUT_MS = 15_000;

/** 모든 공급자 요청에서 리다이렉트를 차단하는 `fetch` 래퍼. `send`를 주지 않으면 호출 시점의 전역 `fetch`를 쓴다. */
function noRedirectFetch(send?: typeof fetch): typeof fetch {
	return ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
		(send ?? fetch)(input, { ...init, redirect: "error" })) as typeof fetch;
}

/**
 * `service` 공급자에 보내는 요청의 주소와 `fetch`. 공식 주소가 있는 공급자는 언제나 그 주소를 쓴다. `openai-compatible`은 키와 함께
 * 저장된 `baseUrl`을 쓰고, 공개 호스트의 `https:` 주소가 아니면 `BAD_REQUEST`다.
 */
function endpointOf(service: AiProviderId, options: Pick<ProviderRequestOptions, "baseUrl" | "fetch" | "network">) {
	if (service !== "openai-compatible") {
		return { baseURL: BASE_URLS[service], fetch: noRedirectFetch(options.fetch) };
	}
	const baseURL = safeBaseUrl(options.baseUrl ?? "");
	if (baseURL === undefined) {
		throw new MontiError("BAD_REQUEST", "OpenAI 호환 키에는 공개 호스트의 `https://` 주소가 있어야 합니다");
	}
	return { baseURL, fetch: createPublicFetch(options) };
}

/**
 * `service` 공급자의 `model` 모델. 주소와 전달한 키를 명시해, 환경 변수의 주소나 키를 쓰지 않는다. 공급자는 호출마다 새로 만든다.
 * `openai-compatible`은 여러 공급자가 함께 따르는 Chat Completions API로 부른다.
 */
export function createModel(options: CreateModelOptions): LanguageModel {
	const settings = { ...endpointOf(options.service, options), apiKey: options.apiKey };
	switch (options.service) {
		case "openai":
			return createOpenAI(settings)(options.model);
		case "anthropic":
			return createAnthropic(settings)(options.model);
		case "google":
			return createGoogleGenerativeAI(settings)(options.model);
		case "openrouter":
			return createOpenRouter(settings)(options.model);
		case "openai-compatible":
			return createOpenAI(settings).chat(options.model);
	}
}

/** `service` 공급자 API가 받는 인증 헤더. */
function authHeaders(service: AiProviderId, secret: string): Record<string, string> {
	switch (service) {
		case "anthropic":
			return { "x-api-key": secret, "anthropic-version": "2023-06-01" };
		case "google":
			return { "x-goog-api-key": secret };
		default:
			return { authorization: `Bearer ${secret}` };
	}
}

/**
 * `service` 공급자 API의 `path`에 `secret`으로 `GET` 요청을 보내 JSON 본문을 돌려준다. 리다이렉트는 따라가지 않고 거절한다(인증
 * 헤더가 다른 곳으로 가지 않게). 요청이 실패하거나, `2xx`가 아니거나, 제한 시간(`timeoutMs`) 안에 본문을 다 받지 못하면 오류를
 * 던지며, 오류에는 키도 응답 본문도 담지 않는다. `signal`이 취소되면 그 취소 사유를 그대로 던진다.
 */
export async function requestProvider(
	service: AiProviderId,
	secret: string,
	path: string,
	options: ProviderRequestOptions = {},
): Promise<unknown> {
	const { baseURL, fetch: send } = endpointOf(service, options);
	const timeout = AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS);
	const signal = options.signal === undefined ? timeout : AbortSignal.any([options.signal, timeout]);
	function fail(reason: string): never {
		options.signal?.throwIfAborted();
		throw new Error(`"${service}" 공급자 API${timeout.aborted ? "가 제한 시간 안에 답하지 않았습니다" : reason}`);
	}
	const init = { headers: authHeaders(service, secret), signal };
	const response = await send(`${baseURL}${path}`, init).catch(() => fail("에 연결하지 못했습니다"));
	if (!response.ok) {
		await response.body?.cancel().catch(() => undefined);
		throw new Error(`"${service}" 공급자 API가 ${response.status} 오류로 응답했습니다`);
	}
	return response.json().catch(() => fail(" 응답을 해석하지 못했습니다"));
}

/**
 * 내장 AI 공급자 5종의 키 서비스. `check`는 공급자의 확인 경로에 비밀값으로 요청해, 키가 맞으면 끝나고 아니면 오류를 던진다.
 * `openai-compatible`만 키마다 API 주소를 받고, 오류를 `200`으로 답하는 서버가 있어 응답이 모델 목록인지도 본다. `timeoutMs`는 확인
 * 한 번의 제한 시간이다.
 */
export function createAiKeyServices(
	send?: typeof fetch,
	network?: Network,
	timeoutMs?: number,
): KeyServiceDefinition[] {
	return AI_PROVIDERS.map((service) => {
		async function check(secret: string, context?: KeyCheckContext): Promise<void> {
			const options = { fetch: send, network, baseUrl: context?.baseUrl, timeoutMs };
			const body = await requestProvider(service, secret, CHECK_PATHS[service], options);
			if (service === "openai-compatible") modelsOf(service, body);
		}
		const baseUrl = service === "openai-compatible" ? { baseUrl: true } : {};
		return { service, label: LABELS[service], ...baseUrl, check };
	});
}
