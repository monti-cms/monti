import { normalizeBaseUrl } from "../../../shared/lib/base-url.ts";

// `API 키` 등록·수정 대화창의 순수 입력 검증. 이름 · 주소 · 비밀 키는 앞뒤 공백을 정리해 검증하고 보낸다.

export interface KeyFormInput {
	name: string;
	/** 키마다 API 주소를 받는 서비스(`baseUrl: true`)의 주소 칸. 받지 않는 서비스면 생략한다. */
	baseUrl?: string;
	secret: string;
}

export interface KeyFormErrors {
	name?: true;
	baseUrl?: "required" | "invalid";
	secret?: true;
}

export type KeyFormResult =
	| { ok: true; mode: "create"; data: { name: string; base_url?: string; secret: string } }
	| { ok: true; mode: "edit"; data: { name: string; base_url?: string; secret?: string } }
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

/** API 키 등록·수정 폼 입력을 정리하고 검증한다. 수정 시 빈 비밀 키는 요청에서 생략한다. */
export function validateKeyForm(mode: "create" | "edit", input: KeyFormInput): KeyFormResult {
	const name = input.name.trim();
	const secret = input.secret.trim();
	const baseUrl = readBaseUrl(input.baseUrl);
	const errors: KeyFormErrors = { ...baseUrl.errors };
	if (name.length === 0) errors.name = true;
	if (mode === "create" && secret.length === 0) errors.secret = true;
	if (Object.keys(errors).length > 0) return { ok: false, errors };
	const data = { name, ...baseUrl.data };
	if (mode === "create") return { ok: true, mode: "create", data: { ...data, secret } };
	return { ok: true, mode: "edit", data: secret.length > 0 ? { ...data, secret } : data };
}

/** 저장하기 전 연결 확인의 입력을 정리하고 검증한다. 저장된 키(`stored`)는 비밀 키를 비워 두면 저장된 비밀값으로 확인한다. */
export function validateKeyCheck(stored: boolean, input: Omit<KeyFormInput, "name">): KeyCheckResult {
	const secret = input.secret.trim();
	const baseUrl = readBaseUrl(input.baseUrl);
	const errors: KeyFormErrors = { ...baseUrl.errors };
	if (!stored && secret.length === 0) errors.secret = true;
	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: secret.length > 0 ? { ...baseUrl.data, secret } : baseUrl.data };
}
