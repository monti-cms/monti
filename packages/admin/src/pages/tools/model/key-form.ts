import { normalizeBaseUrl } from "../../../shared/lib/base-url.ts";

// `API 키` 등록·수정 대화창의 순수 입력 검증. 이름 · 주소 · 비밀 키는 앞뒤 공백을 정리해 검증하고 보낸다.

export interface KeyFormInput {
	/** 수정하는 키를 옮길 서비스. 저장된 서비스 그대로면 생략하고, 있으면 비밀 키도 있어야 한다. */
	newService?: string;
	name: string;
	/** 키마다 API 주소를 받는 서비스(`baseUrl: true`)의 주소 칸. 받지 않는 서비스면 생략한다. */
	baseUrl?: string;
	/** 수정하는 키에 저장된 주소. `baseUrl`이 이것과 다르면 비밀 키도 있어야 한다. */
	storedBaseUrl?: string | null;
	secret: string;
}

export interface KeyFormErrors {
	name?: true;
	baseUrl?: "required" | "invalid";
	/** `true`는 꼭 적어야 하는데 비었다는 뜻이고, `"moved"`는 공급자나 주소를 바꿔서 적어야 한다는 뜻이다. */
	secret?: true | "moved";
}

export type KeyFormResult =
	| { ok: true; mode: "create"; data: { name: string; base_url?: string; secret: string } }
	| { ok: true; mode: "edit"; data: { service?: string; name: string; base_url?: string; secret?: string } }
	| { ok: false; errors: KeyFormErrors };

export type KeyCheckResult =
	| { ok: true; data: { base_url?: string; secret?: string } }
	| { ok: false; errors: KeyFormErrors };

/** 주소 칸을 읽는다: 잘못이 있으면 `errors`, 없으면 요청에 실을 `data`. 주소를 받지 않는 서비스는 둘 다 비어 있다. */
function readBaseUrl(text: string | undefined): { errors: KeyFormErrors; data: { base_url?: string } } {
	if (text === undefined) return { errors: {}, data: {} };
	if (text.trim().length === 0) return { errors: { baseUrl: "required" }, data: {} };
	const base_url = normalizeBaseUrl(text);
	return base_url === undefined ? { errors: { baseUrl: "invalid" }, data: {} } : { errors: {}, data: { base_url } };
}

/**
 * 연결에 쓰는 주소와 비밀 키를 읽는다. 저장된 비밀값이 다른 공급자나 새 주소로 나가지 않도록(core도 거절한다), 저장된 키(`stored`)는
 * 둘 다 그대로일 때만 비밀 키를 비울 수 있고, 그때는 주소와 비밀 키를 요청에서 생략한다.
 */
function readConnection(
	stored: boolean,
	input: Omit<KeyFormInput, "name">,
): { errors: KeyFormErrors; data: { base_url?: string; secret?: string } } {
	const secret = input.secret.trim();
	const { errors, data } = readBaseUrl(input.baseUrl);
	if (secret.length > 0) return { errors, data: { ...data, secret } };
	if (!stored) return { errors: { ...errors, secret: true }, data: {} };
	const readdressed = input.baseUrl !== undefined && data.base_url !== input.storedBaseUrl;
	const moved = input.newService !== undefined || readdressed;
	return { errors: moved ? { ...errors, secret: "moved" } : errors, data: {} };
}

/** API 키 등록·수정 폼 입력을 정리하고 검증한다. */
export function validateKeyForm(mode: "create" | "edit", input: KeyFormInput): KeyFormResult {
	const name = input.name.trim();
	const connection = readConnection(mode === "edit", input);
	const errors: KeyFormErrors = { ...connection.errors };
	if (name.length === 0) errors.name = true;
	if (Object.keys(errors).length > 0) return { ok: false, errors };
	const data = { name, ...connection.data };
	if (mode === "create") return { ok: true, mode: "create", data: { ...data, secret: input.secret.trim() } };
	const { newService: service } = input;
	return { ok: true, mode: "edit", data: service === undefined ? data : { service, ...data } };
}

/** 저장하기 전 연결 확인의 입력을 정리하고 검증한다. `data`에 `secret`이 없으면 저장된 키(`stored`)를 그대로 확인한다. */
export function validateKeyCheck(stored: boolean, input: Omit<KeyFormInput, "name">): KeyCheckResult {
	const { errors, data } = readConnection(stored, input);
	return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, data };
}
