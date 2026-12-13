import type { Block, Entry, PublicationState } from "../data/types.ts";

// 데모용 질의 도우미: core `entries.list`와 같이 슬러그 · 텍스트 필드 · 본문 블록 전체에서 검색한다.

export interface EntryFilter {
	collection?: string;
	/** 원문 언어의 발행 상태 가운데 하나. */
	status?: PublicationState;
	/** 이 언어가 있는 글만. */
	locale?: string;
	/** 폴더 id. `null`은 폴더 밖(맨 위). */
	folder?: string | null;
	/** 슬러그 · 텍스트 필드 · 본문에서 찾는 말(대소문자 무시). */
	q?: string;
}

function collectFieldTexts(fields: Record<string, unknown>, out: string[]) {
	for (const value of Object.values(fields)) {
		if (typeof value === "string") {
			if (value.length > 0) out.push(value);
		} else if (Array.isArray(value)) {
			for (const item of value) {
				if (typeof item === "string" && item.length > 0) out.push(item);
			}
		} else if (value && typeof value === "object") {
			collectFieldTexts(value as Record<string, unknown>, out);
		}
	}
}

function collectBlockTexts(blocks: readonly Block[] | undefined, out: string[]) {
	if (!blocks) return;
	for (const block of blocks) {
		if ("content" in block && Array.isArray(block.content)) {
			for (const node of block.content) {
				if ("text" in node && typeof node.text === "string" && node.text.length > 0) out.push(node.text);
			}
		}
		if ("caption" in block && typeof block.caption === "string" && block.caption.length > 0) out.push(block.caption);
		if ("code" in block && typeof block.code === "string" && block.code.length > 0) out.push(block.code);
		if ("items" in block && Array.isArray(block.items)) {
			for (const item of block.items) {
				if (Array.isArray(item)) {
					for (const node of item) {
						if (node && typeof node === "object" && "text" in node && typeof node.text === "string")
							out.push(node.text);
					}
				}
			}
		}
		if ("children" in block && Array.isArray(block.children)) {
			collectBlockTexts(block.children as readonly Block[], out);
		}
	}
}

function searchableText(entry: Entry): string {
	const parts: string[] = [];
	if (entry.slug) parts.push(entry.slug);
	collectFieldTexts(entry.fields, parts);
	collectBlockTexts(entry.body?.blocks, parts);
	return parts.join(" ").toLowerCase();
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
			(q === undefined || q === "" || searchableText(entry).includes(q)),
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
