import type { Entry, PublicationState } from "../data/types.ts";

// 데모용 간단한 도우미: 몇 가지로 거르고, 제목으로 찾고, 한 페이지를 자르고, 센다. 서버 질의를 흉내 내지 않는다.

export interface EntryFilter {
	collection?: string;
	/** 원문 언어의 발행 상태 가운데 하나. */
	status?: PublicationState;
	/** 이 언어가 있는 글만. */
	locale?: string;
	/** 폴더 id. `null`은 폴더 밖(맨 위). */
	folder?: string | null;
	/** 제목(`fields.title`, 없으면 `fields.name`)이나 슬러그에 들어 있는 말(대소문자 무시). */
	q?: string;
}

const titleOf = (entry: Entry) => String(entry.fields.title ?? entry.fields.name ?? "");

/** 조건에 모두 맞는 글. 순서는 그대로(데모 데이터는 최근에 고친 순이다). */
export function filterEntries(entries: readonly Entry[], filter: EntryFilter): Entry[] {
	const q = filter.q?.trim().toLowerCase();
	return entries.filter(
		(entry) =>
			(filter.collection === undefined || entry.collection === filter.collection) &&
			(filter.status === undefined || entry.locales[entry.source_locale] === filter.status) &&
			(filter.locale === undefined || Object.hasOwn(entry.locales, filter.locale)) &&
			(filter.folder === undefined || entry.folder_id === filter.folder) &&
			(q === undefined || q === "" || `${titleOf(entry)} ${entry.slug ?? ""}`.toLowerCase().includes(q)),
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
