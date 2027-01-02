import type { Schema, Template } from "../../../data/types.ts";

// 도구 화면(`API 키` · `템플릿`)의 순수 정렬 · 필터 · 마스킹 · 입력 검증.

export type SortOrder = "asc" | "desc";
export type TemplateSortKey = "name" | "collection" | "updated_at";

function compareText(a: string, b: string): number {
	return a.localeCompare(b, "ko", { numeric: true });
}

function compareIsoDate(a: string, b: string): number {
	return new Date(a).getTime() - new Date(b).getTime();
}

/** 저장된 API 키의 끝 4자리를 가림 기호 뒤에 붙여 표시 문자열로 만든다. */
export function maskKeyLast4(last4: string): string {
	return `••••${last4}`;
}

export interface KeyFormInput {
	name: string;
	secret: string;
}

export interface KeyFormErrors {
	name?: true;
	secret?: true;
}

export type KeyFormResult =
	| { ok: true; mode: "create"; data: { name: string; secret: string } }
	| { ok: true; mode: "edit"; data: { name: string; secret?: string } }
	| { ok: false; errors: KeyFormErrors };

/** API 키 등록·수정 폼 입력을 정리하고 검증한다. 수정 시 빈 비밀 키는 요청에서 생략한다. */
export function validateKeyForm(mode: "create" | "edit", input: KeyFormInput): KeyFormResult {
	const name = input.name.trim();
	const secret = input.secret.trim();
	const errors: KeyFormErrors = {};
	if (name.length === 0) errors.name = true;
	if (mode === "create" && secret.length === 0) errors.secret = true;
	if (errors.name || errors.secret) return { ok: false, errors };
	if (mode === "create") return { ok: true, mode: "create", data: { name, secret } };
	return { ok: true, mode: "edit", data: secret.length > 0 ? { name, secret } : { name } };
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
