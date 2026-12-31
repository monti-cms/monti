import { MontiError, type WriteContext } from "@monti-cms/core";
import { deleteLinks, insertLinks, lockActiveEntries } from "../db/queries";
import type { InboxEntryLink } from "../types";

const keyOf = (link: InboxEntryLink) => `${link.collection}:${link.entry_id}`;

/** 겹치는 연결은 하나만 남긴다. */
export function uniqueLinks(links: InboxEntryLink[]): InboxEntryLink[] {
	return [...new Map(links.map((link) => [keyOf(link), link])).values()];
}

/**
 * 새로 연결할 글이 모두 스키마에 있는 컬렉션의 활성 글인지 확인하고, 이 트랜잭션이 끝날 때까지 휴지통 이동과 영구 삭제를 막는다.
 * 겹친 쓰기끼리 서로 기다리다 멈추지 않도록 컬렉션 이름 순으로 잠근다.
 */
export async function requireActiveEntries(ctx: WriteContext, links: InboxEntryLink[]): Promise<void> {
	for (const collection of [...new Set(links.map((link) => link.collection))].sort()) {
		if (!Object.hasOwn(ctx.schema.collections, collection)) {
			throw new MontiError("BAD_REQUEST", `"${collection}" 컬렉션이 없다`);
		}
		const ids = links.filter((link) => link.collection === collection).map((link) => link.entry_id);
		const active = await lockActiveEntries(ctx.db, collection, ids);
		if (active < ids.length) {
			throw new MontiError("BAD_REQUEST", `"${collection}" 컬렉션에 없거나 휴지통에 있는 글은 연결할 수 없다`);
		}
	}
}

/** `links` 가운데 `others`에 없는 연결. */
function without(links: InboxEntryLink[], others: InboxEntryLink[]): InboxEntryLink[] {
	const keys = new Set(others.map(keyOf));
	return links.filter((link) => !keys.has(keyOf(link)));
}

/** `current`에서 `wanted`로 바꿀 때 더할 연결과 뺄 연결. 새로 더하는 연결만 중복을 없앤다. */
export function diffLinks(
	current: InboxEntryLink[],
	wanted: InboxEntryLink[],
): { added: InboxEntryLink[]; removed: InboxEntryLink[] } {
	return { added: without(uniqueLinks(wanted), current), removed: without(current, wanted) };
}

/** 계산해 둔 연결 변경을 반영하고 실제로 바뀐 것이 있는지 돌려준다. */
export async function applyLinks(
	ctx: WriteContext,
	itemId: string,
	added: InboxEntryLink[],
	removed: InboxEntryLink[],
): Promise<boolean> {
	await deleteLinks(ctx.db, itemId, removed);
	await insertLinks(ctx.db, itemId, added);
	return added.length + removed.length > 0;
}
