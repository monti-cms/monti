import type { InboxEntryLinkInput } from "../../types.ts";

// 조각의 글 연결에서 지금 글의 것만 읽고 바꾸는 계산. 다른 글의 연결과 사용 표시는 건드리지 않는다.

/** 연결이 가리키는 글 하나. */
interface EntryRef {
	collection: string;
	entry_id: string;
}

const sameEntry = (a: EntryRef, b: EntryRef): boolean => a.entry_id === b.entry_id && a.collection === b.collection;

/** 조각이 `target` 글에 연결되어 있는지. */
export const isLinkedTo = (links: readonly EntryRef[], target: EntryRef): boolean =>
	links.some((link) => sameEntry(link, target));

/** 조각을 `target` 글에 썼다고 표시했는지. */
export const isUsedIn = (links: readonly (EntryRef & { used_at: unknown })[], target: EntryRef): boolean =>
	links.some((link) => sameEntry(link, target) && link.used_at !== null);

/** `target` 글의 연결만 `change`로 바꾼 저장할 목록. `null`이면 연결을 뺀다. 다른 글의 연결은 `used` 없이 보내 표시를 지킨다. */
export function linksWith(
	links: readonly EntryRef[],
	target: EntryRef,
	change: { used?: boolean } | null,
): InboxEntryLinkInput[] {
	const others = links
		.filter((link) => !sameEntry(link, target))
		.map(({ collection, entry_id }) => ({ collection, entry_id }));
	return change === null ? others : [...others, { ...target, ...change }];
}
