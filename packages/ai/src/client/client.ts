import type { HttpChatTransportInitOptions, UIMessage } from "ai";
import type { AiModelInfo, AiSettings, CompleteInput, ToolApprovalDecision, UpdateAiSettingsInput } from "../run/types";
import { AiClientError, badRequest, errorFromResponse } from "./error";
import type {
	AiCallOptions,
	AiChatTransportOptions,
	AiClient,
	AiClientConversationDetail,
	AiClientConversationSummary,
	AiClientOptions,
	AiFetch,
	AiHeaders,
} from "./types";

const DEFAULT_BASE_URL = "/api/ai";

interface ClientConfig {
	baseUrl: string;
	runUrl: string;
	fetch?: AiFetch;
	credentials: NonNullable<RequestInit["credentials"]>;
	headers?: AiClientOptions["headers"];
}

interface RequestSpec {
	method: "GET" | "POST" | "PATCH" | "DELETE";
	path: string;
	hasBody?: boolean;
	body?: unknown;
	options?: AiCallOptions;
}

/** 브라우저·Node 공용 `@monti-cms/ai/client` 인스턴스를 만든다. `?`·`#`가 포함된 `baseUrl`은 생성 시 거절한다. */
export function createAiClient(options: AiClientOptions = {}): AiClient {
	const baseUrl = normalizeBaseUrl(options.baseUrl);
	const config: ClientConfig = {
		baseUrl,
		runUrl: `${baseUrl}/run`,
		fetch: options.fetch,
		credentials: options.credentials ?? "same-origin",
		headers: options.headers,
	};
	function chatTransportOptions(transport?: AiChatTransportOptions): HttpChatTransportInitOptions<UIMessage> {
		return buildTransportOptions(config, transport);
	}
	function complete(input: Omit<CompleteInput, "signal">, call?: AiCallOptions): Promise<{ value: unknown }> {
		return send<{ value: unknown }>(config, {
			method: "POST",
			path: "/complete",
			hasBody: true,
			body: input,
			options: call,
		});
	}
	return {
		runUrl: config.runUrl,
		chatTransportOptions,
		settings: settingsOf(config),
		models: modelsOf(config),
		conversations: conversationsOf(config),
		complete,
	};
}

function settingsOf(config: ClientConfig): AiClient["settings"] {
	function get(options?: AiCallOptions): Promise<AiSettings> {
		return send<AiSettings>(config, { method: "GET", path: "/settings", options });
	}
	function update(input: UpdateAiSettingsInput, options?: AiCallOptions): Promise<AiSettings> {
		return send<AiSettings>(config, { method: "PATCH", path: "/settings", hasBody: true, body: input, options });
	}
	return { get, update };
}

function modelsOf(config: ClientConfig): AiClient["models"] {
	function list(input: { keyId: string }, options?: AiCallOptions): Promise<AiModelInfo[]> {
		if (input.keyId === "") return Promise.reject(badRequest("keyId는 비어 있을 수 없습니다"));
		const path = `/models?keyId=${encodeURIComponent(input.keyId)}`;
		return send<AiModelInfo[]>(config, { method: "GET", path, options });
	}
	return { list };
}

function conversationsOf(config: ClientConfig): AiClient["conversations"] {
	function list(options?: AiCallOptions): Promise<AiClientConversationSummary[]> {
		return send<AiClientConversationSummary[]>(config, { method: "GET", path: "/conversations", options });
	}
	function create(input?: { title?: string }, options?: AiCallOptions): Promise<AiClientConversationSummary> {
		const spec: RequestSpec =
			input === undefined
				? { method: "POST", path: "/conversations", options }
				: { method: "POST", path: "/conversations", hasBody: true, body: input, options };
		return send<AiClientConversationSummary>(config, spec);
	}
	function get(input: { id: string }, options?: AiCallOptions): Promise<AiClientConversationDetail> {
		const encoded = encodeConversationId(input.id);
		if (encoded instanceof AiClientError) return Promise.reject(encoded);
		return send<AiClientConversationDetail>(config, { method: "GET", path: `/conversations/${encoded}`, options });
	}
	function remove(input: { id: string }, options?: AiCallOptions): Promise<void> {
		const encoded = encodeConversationId(input.id);
		if (encoded instanceof AiClientError) return Promise.reject(encoded);
		return send<void>(config, { method: "DELETE", path: `/conversations/${encoded}`, options });
	}
	return { list, create, get, delete: remove };
}

function normalizeBaseUrl(baseUrl = DEFAULT_BASE_URL): string {
	if (baseUrl.includes("?") || baseUrl.includes("#")) {
		throw new Error("baseUrl에는 ?나 #를 포함할 수 없습니다");
	}
	return baseUrl.replace(/\/+$/, "");
}

function encodeConversationId(id: string): string | AiClientError {
	if (id === "" || id === "." || id === "..") return badRequest("올바른 대화 ID가 아닙니다");
	return encodeURIComponent(id);
}

function serializeBody(body: unknown): string {
	let serialized: string | undefined;
	try {
		serialized = JSON.stringify(body);
	} catch {
		throw badRequest("요청 본문을 JSON으로 직렬화할 수 없습니다");
	}
	if (serialized === undefined) throw badRequest("요청 본문을 JSON으로 직렬화할 수 없습니다");
	return serialized;
}

async function resolveHeaders(
	base: AiClientOptions["headers"],
	override: AiHeaders | undefined,
	isJson: boolean,
): Promise<Headers> {
	const merged = new Headers();
	const resolved = typeof base === "function" ? await base() : base;
	applyHeaders(merged, resolved);
	applyHeaders(merged, override);
	if (isJson) merged.set("content-type", "application/json");
	else merged.delete("content-type");
	return merged;
}

function applyHeaders(target: Headers, source: AiHeaders | undefined): void {
	if (source === undefined) return;
	for (const [key, value] of new Headers(source)) target.set(key, value);
}

async function send<T>(config: ClientConfig, spec: RequestSpec): Promise<T> {
	const serialized = spec.hasBody ? serializeBody(spec.body) : undefined;
	const headers = await resolveHeaders(config.headers, spec.options?.headers, spec.hasBody === true);
	const init: RequestInit = {
		method: spec.method,
		credentials: config.credentials,
		...(spec.options?.signal === undefined ? {} : { signal: spec.options.signal }),
		...([...headers.keys()].length === 0 ? {} : { headers }),
		...(serialized === undefined ? {} : { body: serialized }),
	};
	const fetcher = config.fetch ?? globalThis.fetch;
	const response = await fetcher(`${config.baseUrl}${spec.path}`, init);
	if (!response.ok) throw await errorFromResponse(response);
	if (response.status === 204) return undefined as T;
	return parseSuccessJson<T>(response);
}

async function parseSuccessJson<T>(response: Response): Promise<T> {
	const text = await response.text();
	try {
		return JSON.parse(text) as T;
	} catch {
		throw new AiClientError(response.status, "INVALID_RESPONSE", "서버 응답이 올바른 JSON이 아닙니다");
	}
}

function buildTransportOptions(
	config: ClientConfig,
	transport: AiChatTransportOptions = {},
): HttpChatTransportInitOptions<UIMessage> {
	if (transport.conversationId === "") throw badRequest("conversationId는 비어 있을 수 없습니다");
	const override = {
		...(transport.keyId === undefined ? {} : { keyId: transport.keyId }),
		...(transport.model === undefined ? {} : { model: transport.model }),
	};
	async function prepareSendMessagesRequest(request: { messages: UIMessage[]; headers?: AiHeaders }) {
		const body =
			transport.conversationId === undefined
				? { messages: request.messages, ...override }
				: storedRunBody(transport.conversationId, request.messages, override);
		const merged = await resolveHeaders(config.headers, request.headers, true);
		return { body, headers: Object.fromEntries(merged.entries()) };
	}
	return {
		api: config.runUrl,
		credentials: config.credentials,
		...(config.fetch === undefined ? {} : { fetch: config.fetch }),
		prepareSendMessagesRequest,
	};
}

function storedRunBody(
	conversationId: string,
	messages: UIMessage[],
	override: { keyId?: string; model?: string },
): object {
	const last = messages.at(-1);
	if (last === undefined) throw badRequest("전송할 메시지가 비어 있습니다");
	if (last.role === "assistant") {
		const approvals = approvalsFromMessage(last);
		if (approvals.length === 0) throw badRequest("승인 응답이 포함된 도구 파트가 없습니다");
		return { conversationId, approvals, ...override };
	}
	if (last.role === "user") {
		const message = last.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");
		return { conversationId, message, ...override };
	}
	throw badRequest("저장형 대화에서 보낼 수 없는 메시지입니다");
}

function approvalsFromMessage(message: UIMessage): ToolApprovalDecision[] {
	const decisions: ToolApprovalDecision[] = [];
	for (const part of message.parts) {
		const decision = approvalFromPart(part);
		if (decision !== undefined) decisions.push(decision);
	}
	return decisions;
}

function approvalFromPart(part: unknown): ToolApprovalDecision | undefined {
	if (typeof part !== "object" || part === null) return undefined;
	if (Reflect.get(part, "state") !== "approval-responded") return undefined;
	const approval = Reflect.get(part, "approval");
	if (typeof approval !== "object" || approval === null) return undefined;
	const id = Reflect.get(approval, "id");
	const approved = Reflect.get(approval, "approved");
	const reason = Reflect.get(approval, "reason");
	if (typeof id !== "string" || typeof approved !== "boolean") return undefined;
	return typeof reason === "string" ? { approvalId: id, approved, reason } : { approvalId: id, approved };
}
