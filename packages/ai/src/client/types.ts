import type { HttpChatTransportInitOptions, UIMessage } from "ai";
import type { AiModelInfo, AiSettings, CompleteInput, UpdateAiSettingsInput } from "../run/types";

export type AiFetch = (input: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>;

export type AiHeaders = NonNullable<RequestInit["headers"]>;

export interface AiClientOptions {
	/** 접두 경로 또는 베이스 URL (기본: `"/api/ai"`). `""`·`"/"`는 루트, 끝 슬래시 제거. `?`·`#` 포함 시 생성 시 거절. */
	baseUrl?: string;
	fetch?: AiFetch;
	/** 쿠키 전송 정책 (기본: `"same-origin"`). */
	credentials?: RequestInit["credentials"];
	/** 모든 요청에 붙일 기본 헤더(정적 값 또는 동기·비동기 함수). */
	headers?: AiHeaders | (() => AiHeaders | Promise<AiHeaders>);
}

export interface AiCallOptions {
	signal?: AbortSignal;
	headers?: AiHeaders;
}

export interface AiChatTransportOptions {
	/** 지정하면 저장형 대화(`conversationId`), 생략하면 에디터 버블 임시 대화(`messages`)로 보낸다. */
	conversationId?: string;
	keyId?: string;
	model?: string;
}

export interface AiClientConversationSummary {
	id: string;
	title: string;
	createdAt: string;
	updatedAt: string;
}

export interface AiClientConversationDetail extends AiClientConversationSummary {
	messages: UIMessage[];
}

export interface AiClient {
	/** 스트리밍 실행 URL (`<baseUrl>/run`). */
	readonly runUrl: string;
	/** AI SDK v7 `new DefaultChatTransport(client.chatTransportOptions(...))`에 바로 넘길 옵션. */
	chatTransportOptions(options?: AiChatTransportOptions): HttpChatTransportInitOptions<UIMessage>;
	settings: {
		get(options?: AiCallOptions): Promise<AiSettings>;
		update(input: UpdateAiSettingsInput, options?: AiCallOptions): Promise<AiSettings>;
	};
	models: {
		list(input: { keyId: string }, options?: AiCallOptions): Promise<AiModelInfo[]>;
	};
	conversations: {
		list(options?: AiCallOptions): Promise<AiClientConversationSummary[]>;
		create(input?: { title?: string }, options?: AiCallOptions): Promise<AiClientConversationSummary>;
		get(input: { id: string }, options?: AiCallOptions): Promise<AiClientConversationDetail>;
		delete(input: { id: string }, options?: AiCallOptions): Promise<void>;
	};
	complete(input: Omit<CompleteInput, "signal">, options?: AiCallOptions): Promise<{ value: unknown }>;
}
