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
