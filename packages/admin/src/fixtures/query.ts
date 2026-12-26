import type { Block, Collection, CoreEntry as Entry, Field, PublicationState, Schema } from "../data/types.ts";

// 데모용 질의 도우미: core `entries.list`와 같이 슬러그 · 스키마 `text` 필드 · 본문 블록(`type: "text"` 무공백 결합)에서 검색한다.

export interface EntryFilter {
	collection?: string;
	/** 원문 언어의 발행 상태 가운데 하나. */
	status?: PublicationState;
	/** 이 언어가 있는 글만. */
	locale?: string;
	/** 폴더 id. `null`은 폴더 밖(맨 위). */
	folder?: string | null;
	/** 슬러그 · `text` 필드 · 본문에서 찾는 말(대소문자 무시). */
	q?: string;
	/** 주어지면 컬렉션의 `text` 필드만 검색해 관계 ID·미디어 ID가 섞이지 않게 한다. */
	schema?: Schema;
}

function collectTextFieldsBySchema(fields: Record<string, unknown>, defs: Record<string, Field>, out: string[]) {
	for (const [key, def] of Object.entries(defs)) {
		const value = fields[key];
		if (def.type === "text") {
			if (typeof value === "string" && value.length > 0) out.push(value);
		} else if (def.type === "conditional" && value && typeof value === "object") {
			const record = value as Record<string, unknown>;
			const option = typeof record.option === "string" ? def.options[record.option] : undefined;
			if (option && record.fields && typeof record.fields === "object") {
				collectTextFieldsBySchema(record.fields as Record<string, unknown>, option.fields, out);
			}
		}
	}
}

function collectFallbackScalarStrings(fields: Record<string, unknown>, out: string[]) {
	for (const value of Object.values(fields)) {
		if (typeof value === "string" && value.length > 0) out.push(value);
	}
}

function blockMatchesQuery(blocks: readonly Block[] | undefined, q: string): boolean {
	if (!blocks) return false;
	for (const block of blocks) {
		if ("content" in block && Array.isArray(block.content)) {
			// core `bodyMatches`와 같이 인라인 `type: "text"` 조각을 공백 없이 이어 서식으로 나뉜 단어도 찾는다.
			const text = block.content
				.filter((node) => node.type === "text" && typeof node.text === "string")
				.map((node) => (node.type === "text" ? node.text : ""))
				.join("")
				.toLowerCase();
			if (text.includes(q)) return true;
		}
		if ("children" in block && Array.isArray(block.children)) {
			if (blockMatchesQuery(block.children as readonly Block[], q)) return true;
		}
	}
	return false;
}

function entryMatchesQuery(entry: Entry, q: string, collection?: Collection): boolean {
	if (entry.slug?.toLowerCase().includes(q)) return true;
	const parts: string[] = [];
	if (collection) collectTextFieldsBySchema(entry.fields, collection.fields, parts);
	else collectFallbackScalarStrings(entry.fields, parts);
	if (parts.some((text) => text.toLowerCase().includes(q))) return true;
	if (collection && !collection.body) return false;
	return blockMatchesQuery(entry.body?.blocks, q);
}

/** 조건에 모두 맞는 글. 순서는 그대로(데모 데이터는 최근에 고친 순이다). */
export function filterEntries(entries: readonly Entry[], filter: EntryFilter): Entry[] {
	const q = filter.q?.trim().toLowerCase();
	return entries.filter(
		(entry) =>
			(filter.collection === undefined || entry.collection === filter.collection) &&
			(filter.status === undefined || entry.locales[entry.source_locale] === filter.status) &&
			(filter.locale === undefined || Object.hasOwn(entry.locales, filter.locale)) &&
			(filter.folder === undefined || entry.folder_id === filter.folder) &&
			(q === undefined || q === "" || entryMatchesQuery(entry, q, filter.schema?.collections[entry.collection])),
	);
}

/** `page`(1부터) 쪽의 항목과 전체 수. 범위 밖 쪽은 빈 항목이다. */
export function pageOf<T>(
	items: readonly T[],
	page: number,
	size: number,
): { items: T[]; total: number; pages: number } {
	const start = (Math.max(1, Math.floor(page)) - 1) * size;
	return {
		items: items.slice(start, start + size),
		total: items.length,
		pages: Math.max(1, Math.ceil(items.length / size)),
	};
}

/** 컬렉션마다 글 수(사이드바). */
export function countByCollection(entries: readonly Entry[]): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const entry of entries) counts[entry.collection] = (counts[entry.collection] ?? 0) + 1;
	return counts;
}
