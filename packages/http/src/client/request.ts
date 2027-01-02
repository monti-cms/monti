import { badRequest } from "./error";
import type { BuiltRequest, CoreIdGetResource, RequestTarget } from "./types";

/** 쿼리 점 표기에서 금지하는 프로토타입 오염 키. */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** 경로 세그먼트로 쓸 수 없는 `id` 값. */
const INVALID_IDS = new Set(["", ".", ".."]);

/** `get`·`update`·`delete`처럼 `:id` 경로 분기를 지원하는 표준 동사. */
const ID_ACTIONS = new Set(["get", "update", "delete"]);

/** 브라우저에는 코어 작업 명세의 런타임 값이 없다. 코어 식별자 조회 타입과 이 이름들이 어긋나지 않게 검사한다. */
const ID_REQUIRED_GET_RESOURCES = {
	entries: true,
	media: true,
	templates: true,
	trash: true,
	translationStatus: true,
} satisfies Record<CoreIdGetResource, true>;

/** `baseUrl`을 검증하고 끝 슬래시를 뗀다. `?`·`#`가 들어 있으면 생성 시 바로 거절한다. */
export function normalizeBaseUrl(baseUrl = "/api"): string {
	if (baseUrl.includes("?") || baseUrl.includes("#")) {
		throw badRequest("baseUrl에는 쿼리(?)나 해시(#)를 넣을 수 없다");
	}
	return baseUrl.replace(/\/$/, "");
}

/** 리소스·액션·입력·`dryRun`으로 REST 요청의 메서드·URL·JSON 본문을 만든다. */
export function buildRequest(baseUrl: string, target: RequestTarget, input: unknown): BuiltRequest {
	const method = methodOf(target.action);
	const { id, rest } = splitInput(target.action, input);
	if (target.action === "get" && id === undefined && Object.hasOwn(ID_REQUIRED_GET_RESOURCES, target.resource)) {
		throw badRequest(`${target.resource}.get에는 문자열 id가 필요하다`);
	}
	const path = pathOf(baseUrl, target, id);
	if (method === "GET") return getRequest(path, rest, target.dryRun);
	const url = target.dryRun ? `${path}?dryRun=true` : path;
	const body = bodyOf(target.action, rest);
	return { url, method, body };
}

function methodOf(action: string): string {
	if (action === "list" || action === "get") return "GET";
	if (action === "update") return "PATCH";
	if (action === "delete") return "DELETE";
	return "POST";
}

function pathOf(baseUrl: string, target: RequestTarget, id: string | undefined): string {
	const resource = encodeURIComponent(target.resource);
	if (id !== undefined) return `${baseUrl}/${resource}/${encodeURIComponent(id)}`;
	if (isStandardVerb(target.action)) return `${baseUrl}/${resource}`;
	return `${baseUrl}/${resource}/${encodeURIComponent(target.action)}`;
}

function isStandardVerb(action: string): boolean {
	return action === "list" || action === "create" || ID_ACTIONS.has(action);
}

/** `:id` 분기 동사(`get`·`update`·`delete`)에서 문자열 `id`가 있으면 검증해 분리한다. */
function splitInput(action: string, input: unknown): { id?: string; rest: unknown } {
	if (!ID_ACTIONS.has(action) || !isPlainObject(input)) return { rest: input };
	if (!Object.hasOwn(input, "id") || typeof input.id !== "string") return { rest: input };
	if (INVALID_IDS.has(input.id)) throw badRequest(`경로 id로 쓸 수 없는 값이다: ${JSON.stringify(input.id)}`);
	const rest: Record<string, unknown> = Object.create(null);
	for (const key of Object.keys(input)) {
		if (key !== "id") rest[key] = input[key];
	}
	return { id: input.id, rest };
}

function getRequest(path: string, input: unknown, dryRun: boolean): BuiltRequest {
	const params = new URLSearchParams();
	if (input !== undefined) {
		if (!isPlainObject(input)) throw badRequest("GET 요청 입력은 객체여야 한다");
		appendObject(params, input, "", new Set([input]));
	}
	if (dryRun) params.set("dryRun", "true");
	const query = params.toString();
	return { url: query === "" ? path : `${path}?${query}`, method: "GET" };
}

function appendObject(
	params: URLSearchParams,
	record: Record<string, unknown>,
	prefix: string,
	ancestors: Set<object>,
): void {
	for (const key of Object.keys(record)) {
		const value = record[key];
		if (value === undefined) continue;
		validateQueryKey(key, prefix);
		const fullKey = prefix === "" ? key : `${prefix}.${key}`;
		appendValue(params, fullKey, value, ancestors);
	}
}

function validateQueryKey(key: string, prefix: string): void {
	if (key.includes(".")) throw badRequest(`쿼리 키에 점(.)을 넣을 수 없다: ${key}`);
	if (FORBIDDEN_KEYS.has(key)) throw badRequest(`쓸 수 없는 쿼리 키다: ${key}`);
	if (prefix === "" && key === "dryRun") throw badRequest("쿼리 입력에 예약 키 dryRun을 쓸 수 없다");
}

function appendValue(params: URLSearchParams, key: string, value: unknown, ancestors: Set<object>): void {
	if (value === null) {
		params.append(key, "null");
		return;
	}
	if (isQueryScalar(value)) {
		params.append(key, String(value));
		return;
	}
	if (Array.isArray(value)) {
		appendArray(params, key, value);
		return;
	}
	if (!isPlainObject(value)) throw badRequest(`쿼리로 직렬화할 수 없는 값이다: ${key}`);
	if (ancestors.has(value)) throw badRequest("쿼리 입력에 순환 참조가 있다");
	ancestors.add(value);
	appendObject(params, value, key, ancestors);
	ancestors.delete(value);
}

function appendArray(params: URLSearchParams, key: string, items: unknown[]): void {
	if (items.length === 0) throw badRequest(`쿼리 배열은 비어 있을 수 없다: ${key}`);
	for (const item of items) {
		if (!isQueryScalar(item)) throw badRequest(`쿼리 배열에는 스칼라 값만 넣을 수 있다: ${key}`);
		params.append(key, String(item));
	}
}

function isQueryScalar(value: unknown): value is string | number | boolean {
	return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function bodyOf(action: string, input: unknown): string | undefined {
	if (input === undefined) return undefined;
	if (action === "delete" && isPlainObject(input) && !hasDefinedField(input)) return undefined;
	let body: string | undefined;
	try {
		body = JSON.stringify(input);
	} catch {
		throw badRequest("요청 본문을 JSON으로 직렬화할 수 없다");
	}
	if (body === undefined) throw badRequest("요청 본문을 JSON으로 직렬화할 수 없다");
	return body;
}

function hasDefinedField(record: Record<string, unknown>): boolean {
	return Object.values(record).some((value) => value !== undefined);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}
