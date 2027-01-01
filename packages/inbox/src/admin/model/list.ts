import type { InboxListInput, InboxStatus } from "../../types.ts";

// 인박스 목록을 부르는 조건과 이어 부를 자리.

/** 서버가 받는 검색어의 가장 긴 길이. */
const MAX_SEARCH = 200;

export interface InboxListQuery {
	/** 생략하면 보관한 조각까지 모두 본다. */
	status?: InboxStatus;
	tags?: readonly string[];
	search: string;
	limit: number;
	offset: number;
}

/** `inbox.list`의 입력. 빈 조건은 빼고, 너무 긴 검색어는 자른다. */
export function buildInboxListInput({ status, tags, search, limit, offset }: InboxListQuery): InboxListInput {
	const text = search.trim().slice(0, MAX_SEARCH);
	return {
		...(status && { status }),
		...(tags && tags.length > 0 && { tags: [...tags] }),
		...(text && { search: text }),
		limit,
		offset,
	};
}

interface Page {
	items: readonly unknown[];
	total: number;
}

/** 지금까지 읽은 묶음 다음의 `offset`. 더 없으면 `undefined`다. */
export function nextInboxOffset(pages: readonly Page[]): number | undefined {
	const last = pages.at(-1);
	const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
	return last && last.items.length > 0 && loaded < last.total ? loaded : undefined;
}

/** 읽어 둔 묶음들에서 `ids`를 뺀다. 이어 부를 자리가 어긋나지 않게 전체 개수도 뺀 만큼 줄인다. */
export function withoutItems<T extends { id: string }, P extends { items: T[]; total: number }>(
	pages: readonly P[],
	ids: readonly string[],
): P[] {
	const gone = pages.flatMap((page) => page.items).filter((item) => ids.includes(item.id)).length;
	return pages.map((page) => ({
		...page,
		items: page.items.filter((item) => !ids.includes(item.id)),
		total: page.total - gone,
	}));
}

/** 고정한 것과 나머지. 고정한 것이 하나도 없으면 나누지 않는다. 서버가 고정한 것을 앞에 주므로 차례는 그대로다. */
export function pinGroups<T extends { pinned_at: unknown }>(items: readonly T[]) {
	const pinned = items.filter((item) => item.pinned_at !== null);
	return { pinned, rest: pinned.length > 0 ? items.filter((item) => item.pinned_at === null) : items };
}
