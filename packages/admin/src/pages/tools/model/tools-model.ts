import type { ApiKey, Schema, Template } from "../../../data/types.ts";

// 도구 화면(`API 키` · `템플릿`)의 순수 정렬 · 필터 · 마스킹 · 입력 검증.

export const KEY_SERVICE_PRESETS = ["openai", "anthropic", "google", "openrouter"] as const;

export type SortOrder = "asc" | "desc";
export type ApiKeySortKey = "name" | "service" | "created_at";
export type TemplateSortKey = "name" | "collection" | "updated_at";

function compareText(a: string, b: string): number {
	return a.localeCompare(b, "ko", { numeric: true });
}

function compareIsoDate(a: string, b: string): number {
	return new Date(a).getTime() - new Date(b).getTime();
}

/** API 키 목록을 지정한 열과 방향으로 정렬한다. 같은 값이면 id로 고정한다. */
export function sortApiKeys(items: readonly ApiKey[], sort: ApiKeySortKey, order: SortOrder): ApiKey[] {
	const dir = order === "asc" ? 1 : -1;
	return [...items].sort((a, b) => {
		const diff =
			sort === "name"
				? compareText(a.name, b.name)
				: sort === "service"
					? compareText(a.service, b.service)
					: compareIsoDate(a.created_at, b.created_at);
		return diff * dir || a.id.localeCompare(b.id);
	});
}

/** 저장된 API 키의 끝 4자리를 가림 기호 뒤에 붙여 표시 문자열로 만든다. */
export function maskKeyLast4(last4: string): string {
	return `••••${last4}`;
}

export interface KeyFormInput {
	service: string;
	name: string;
	secret: string;
}

export interface KeyFormErrors {
	service?: true;
	name?: true;
	secret?: true;
}

export type KeyFormResult =
	| { ok: true; mode: "create"; data: { service: string; name: string; secret: string } }
	| { ok: true; mode: "edit"; data: { name: string; secret?: string } }
	| { ok: false; errors: KeyFormErrors };

/** API 키 추가·수정 폼 입력을 정리하고 검증한다. 수정 시 빈 비밀 키는 요청에서 생략한다. */
export function validateKeyForm(mode: "create" | "edit", input: KeyFormInput): KeyFormResult {
	const service = input.service.trim();
	const name = input.name.trim();
	const secret = input.secret.trim();
	const errors: KeyFormErrors = {};
	if (mode === "create" && service.length === 0) errors.service = true;
	if (name.length === 0) errors.name = true;
	if (mode === "create" && secret.length === 0) errors.secret = true;
	if (errors.service || errors.name || errors.secret) return { ok: false, errors };
	if (mode === "create") return { ok: true, mode: "create", data: { service, name, secret } };
	return { ok: true, mode: "edit", data: secret.length > 0 ? { name, secret } : { name } };
}

export type KeyCheckResult =
	| { ok: true; data: { service: string; secret: string } }
	| { ok: false; errors: { service?: true; secret?: true } };

/** 저장 전 연결 확인 입력(`service`, `secret`)을 저장과 같은 공백 정리 규칙으로 검증한다. */
export function validateKeyCheckInput(input: { service: string; secret: string }): KeyCheckResult {
	const service = input.service.trim();
	const secret = input.secret.trim();
	const errors: { service?: true; secret?: true } = {};
	if (service.length === 0) errors.service = true;
	if (secret.length === 0) errors.secret = true;
	if (errors.service || errors.secret) return { ok: false, errors };
	return { ok: true, data: { service, secret } };
}

/** 스키마에서 본문이 있는(`body: true`) 컬렉션 키만 등록 순서대로 추린다. */
export function bodyCollectionsOf(schema: Schema | undefined): string[] {
	if (schema === undefined) return [];
	return Object.entries(schema.collections)
		.filter(([, collection]) => collection.body === true)
		.map(([key]) => key);
}

export interface TemplateFilterOptions {
	collection: string | null;
	search: string;
	sort: TemplateSortKey;
	order: SortOrder;
	collectionLabel: (key: string) => string;
}

/** 템플릿 목록을 컬렉션과 이름 검색어(대소문자 무시)로 거르고 지정한 기준으로 정렬한다. */
export function filterAndSortTemplates(items: readonly Template[], options: TemplateFilterOptions): Template[] {
	const query = options.search.trim().toLowerCase();
	const dir = options.order === "asc" ? 1 : -1;
	const filtered = items.filter(
		(item) =>
			(options.collection === null || item.collection === options.collection) &&
			(query.length === 0 || item.name.toLowerCase().includes(query)),
	);
	return filtered.sort((a, b) => {
		const diff =
			options.sort === "name"
				? compareText(a.name, b.name)
				: options.sort === "collection"
					? compareText(options.collectionLabel(a.collection), options.collectionLabel(b.collection))
					: compareIsoDate(a.updated_at, b.updated_at);
		return diff * dir || a.id.localeCompare(b.id);
	});
}

/** 표 열 헤더를 눌렀을 때 다음 정렬 기준과 방향을 계산한다. 날짜 열은 첫 클릭이 내림차순, 문자열 열은 오름차순이다. */
export function toggleToolsSort<K extends string>(
	current: { sort: K; order: SortOrder },
	clicked: K,
	defaultDesc: K,
): { sort: K; order: SortOrder } {
	if (current.sort === clicked) return { sort: clicked, order: current.order === "asc" ? "desc" : "asc" };
	return { sort: clicked, order: clicked === defaultDesc ? "desc" : "asc" };
}
