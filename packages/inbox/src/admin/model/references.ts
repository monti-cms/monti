import type { InboxEntryLinkInput } from "../../types.ts";

// 조각의 글 연결에서 지금 글의 것만 읽고 바꾸는 계산. 다른 글의 연결과 사용 표시는 건드리지 않는다.

/** 연결이 가리키는 글 하나. */
export interface EntryRef {
	collection: string;
	entry_id: string;
}

interface UsableLink extends EntryRef {
	used_at: unknown;
}

const sameEntry = (a: EntryRef, b: EntryRef): boolean => a.entry_id === b.entry_id && a.collection === b.collection;

/** 조각이 `target` 글에 연결되어 있는지. */
export const isLinkedTo = (links: readonly EntryRef[], target: EntryRef): boolean =>
	links.some((link) => sameEntry(link, target));

/** 조각을 `target` 글에 썼다고 표시했는지. */
export const isUsedIn = (links: readonly UsableLink[], target: EntryRef): boolean =>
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

/** 지금 글의 자료를 아직 남은 것과 이미 쓴 것으로 나눈다. 받은 차례를 지킨다. */
export function splitByUse<T extends { entries: readonly UsableLink[] }>(items: readonly T[], target: EntryRef) {
	return {
		left: items.filter((item) => !isUsedIn(item.entries, target)),
		used: items.filter((item) => isUsedIn(item.entries, target)),
	};
}

// 아직 저장하지 않은 새 글에 이은 조각. 글이 만들어질 때까지 브라우저가 쥔다.

/** 서버에 아직 적지 못한 연결 하나. */
export interface PendingLink<T> {
	item: T;
	/** 글에 썼다고 표시한 시각. 아직 쓰지 않았으면 `null`. */
	used_at: string | null;
}

interface Identified {
	id: string;
}

/** 연결을 더한다. 이미 있으면 사용 표시만 바꾼다. */
export function withPending<T extends Identified>(
	links: readonly PendingLink<T>[],
	item: T,
	used_at: string | null,
): PendingLink<T>[] {
	return [...withoutPending(links, [item.id]), { item, used_at }];
}

export function withoutPending<T extends Identified>(
	links: readonly PendingLink<T>[],
	ids: readonly string[],
): PendingLink<T>[] {
	return links.filter(({ item }) => !ids.includes(item.id));
}

interface Listed extends Identified {
	pinned_at: string | null;
	created_at: string;
	entries: readonly (EntryRef & { used_at: string | null })[];
}

/** 서버 목록의 차례: 최근에 고정한 것, 최근에 모은 것. 첫 저장으로 목록이 서버의 것으로 바뀌어도 줄이 움직이지 않는다. */
const byListOrder = (a: Listed, b: Listed): number =>
	(b.pinned_at ?? "").localeCompare(a.pinned_at ?? "") ||
	b.created_at.localeCompare(a.created_at) ||
	b.id.localeCompare(a.id);

/** 서버에 적힌 자료에 아직 적지 못한 연결을 합친 지금 글의 자료. 이미 서버에 적힌 조각은 서버의 것을 쓴다. */
export function mergeReferences<T extends Listed>(
	linked: readonly T[],
	pending: readonly PendingLink<T>[],
	target: EntryRef,
): T[] {
	const known = new Set(linked.map(({ id }) => id));
	const waiting = pending
		.filter(({ item }) => !known.has(item.id))
		.map(({ item, used_at }) => ({
			...item,
			entries: [...item.entries.filter((link) => !sameEntry(link, target)), { ...target, used_at }],
		}));
	return waiting.length === 0 ? [...linked] : [...linked, ...waiting].sort(byListOrder);
}
