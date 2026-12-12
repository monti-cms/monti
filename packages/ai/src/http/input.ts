import { MontiError } from "@monti-cms/core";
import type { UIMessage } from "ai";
import { z } from "zod";
import type { AiRunInput, CompleteInput, UpdateAiSettingsInput } from "../run/types";
import { readBody } from "./protocol";
import type { HttpMethod, RouteName, RouteResult } from "./types";

const METHOD_ORDER: readonly HttpMethod[] = ["GET", "POST", "PATCH", "DELETE"];
const NOT_FOUND: RouteResult = { kind: "not_found" };

type MethodMap = Partial<Record<HttpMethod, RouteName>>;

const COLLECTION_ROUTES: Record<string, MethodMap> = {
	settings: { GET: "settings.get", PATCH: "settings.update" },
	models: { GET: "models.list" },
	conversations: { GET: "conversations.list", POST: "conversations.create" },
	run: { POST: "run" },
	complete: { POST: "complete" },
};

const CONVERSATION_ITEM_ROUTES: MethodMap = {
	GET: "conversations.get",
	DELETE: "conversations.delete",
};

const emptyBodySchema = z.strictObject({});

const updateSettingsSchema = z.strictObject({
	keyId: z.string().nullable().optional(),
	model: z.string().nullable().optional(),
});

const createConversationSchema = z.strictObject({
	title: z.string().optional(),
});

const runOverrideFields = {
	keyId: z.string().optional(),
	model: z.string().optional(),
};

const approvalDecisionSchema = z.strictObject({
	approvalId: z.string(),
	approved: z.boolean(),
	reason: z.string().optional(),
});

const uiMessageSchema = z.strictObject({
	id: z.string(),
	role: z.enum(["user", "assistant", "system"]),
	parts: z.array(z.custom<UIMessage["parts"][number]>()),
	metadata: z.unknown().optional(),
});

const runSchema = z.union([
	z.strictObject({
		conversationId: z.string(),
		message: z.string(),
		...runOverrideFields,
	}),
	z.strictObject({
		conversationId: z.string(),
		approvals: z.array(approvalDecisionSchema),
		...runOverrideFields,
	}),
	z.strictObject({
		messages: z.array(uiMessageSchema),
		...runOverrideFields,
	}),
]);

const completeSchema = z.strictObject({
	prompt: z.string(),
	schema: z.record(z.string(), z.unknown()).optional(),
});

function badRequest(message: string, details?: unknown): MontiError {
	return new MontiError("BAD_REQUEST", message, details);
}

/** 9개 고정 AI 라우트와 메서드를 매칭한다. 잘못된 퍼센트 인코딩은 `400`이다. */
export function matchRoute(basePath: string, method: string, pathname: string): RouteResult {
	const segments = segmentsOf(pathname, basePath);
	if (segments.length === 0 || segments.length > 2) return NOT_FOUND;
	const [first, second] = segments;
	if (second === undefined) {
		return resolveMethod(Object.hasOwn(COLLECTION_ROUTES, first) ? COLLECTION_ROUTES[first] : undefined, method);
	}
	if (first !== "conversations" || second === "") return NOT_FOUND;
	return resolveMethod(CONVERSATION_ITEM_ROUTES, method, second);
}

function segmentsOf(pathname: string, basePath: string): string[] {
	if (!pathname.startsWith(`${basePath}/`)) return [];
	const rest = pathname.slice(basePath.length + 1).replace(/\/$/, "");
	if (rest === "") return [];
	return rest.split("/").map(decodeSegment);
}

function decodeSegment(segment: string): string {
	try {
		return decodeURIComponent(segment);
	} catch {
		throw badRequest(`경로의 퍼센트 인코딩이 잘못되었습니다: ${segment}`);
	}
}

function resolveMethod(routes: MethodMap | undefined, method: string, id?: string): RouteResult {
	if (routes === undefined) return NOT_FOUND;
	const normalized = method.toUpperCase();
	const matched = METHOD_ORDER.find((candidate) => candidate === normalized);
	const name = matched === undefined ? undefined : routes[matched];
	if (name !== undefined) return id === undefined ? { kind: "match", name } : { kind: "match", name, id };
	const allow = METHOD_ORDER.filter((candidate) => routes[candidate] !== undefined);
	return { kind: "method_not_allowed", allow };
}

/** 쿼리 파라미터가 하나라도 있으면 `400`으로 거절한다. */
export function rejectQuery(query: URLSearchParams): void {
	if ([...query.keys()].length > 0) throw badRequest("이 경로는 쿼리 파라미터를 받지 않습니다");
}

/** `GET /models`의 쿼리에서 유일하고 비어 있지 않은 `keyId`를 꺼낸다. */
export function parseKeyIdQuery(query: URLSearchParams): string {
	const keys = [...query.keys()];
	if (keys.some((key) => key !== "keyId")) throw badRequest("허용되지 않은 쿼리 파라미터가 포함되어 있습니다");
	const values = query.getAll("keyId");
	if (values.length !== 1 || values[0] === "") throw badRequest("keyId 쿼리 파라미터가 정확히 하나 필요합니다");
	return values[0];
}

/** `PATCH /settings` 본문을 검증한다. 빈 본문은 `{}`로 허용한다. */
export async function parseUpdateSettings(request: Request): Promise<UpdateAiSettingsInput> {
	return parseBody(request, updateSettingsSchema, true);
}

/** `POST /conversations` 본문을 검증한다. 빈 본문은 `{}`로 허용한다. */
export async function parseCreateConversation(request: Request): Promise<{ title?: string }> {
	return parseBody(request, createConversationSchema, true);
}

/** `DELETE /conversations/:id` 본문을 검증한다. 빈 본문은 `{}`로 허용한다. */
export async function parseEmptyBody(request: Request): Promise<void> {
	await parseBody(request, emptyBodySchema, true);
}

/** `POST /run` 본문을 3개 엄격 분기 중 하나로 검증한다. */
export async function parseRunBody(request: Request): Promise<AiRunInput> {
	return parseBody(request, runSchema, false);
}

/** `POST /complete` 본문을 검증한다. */
export async function parseCompleteBody(request: Request): Promise<Omit<CompleteInput, "signal">> {
	return parseBody(request, completeSchema, false);
}

async function parseBody<T>(request: Request, schema: z.ZodType<T>, allowEmpty: boolean): Promise<T> {
	const raw = await readJsonObject(request, allowEmpty);
	const parsed = schema.safeParse(raw);
	if (!parsed.success) throw badRequest("요청 본문이 올바르지 않습니다", parsed.error.issues);
	return parsed.data;
}

async function readJsonObject(request: Request, allowEmpty: boolean): Promise<Record<string, unknown>> {
	const text = await readBody(request);
	if (text === undefined) {
		if (allowEmpty) return {};
		throw badRequest("요청 본문이 비어 있습니다");
	}
	const mediaType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
	if (mediaType !== "application/json") throw badRequest("본문은 Content-Type: application/json이어야 합니다");
	return parsePlainObject(text);
}

function parsePlainObject(text: string): Record<string, unknown> {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		throw badRequest("본문이 올바른 JSON이 아닙니다");
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw badRequest("본문의 최상위 값은 객체여야 합니다");
	}
	return value as Record<string, unknown>;
}
