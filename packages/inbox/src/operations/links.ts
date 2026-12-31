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
		if (active.length < ids.length) {
			throw new MontiError("BAD_REQUEST", `"${collection}" 컬렉션에 없거나 휴지통에 있는 글은 연결할 수 없다`);
		}
	}
}

/** `links` 가운데 `others`에 없는 연결. */
function without(links: InboxEntryLink[], others: InboxEntryLink[]): InboxEntryLink[] {
	const keys = new Set(others.map(keyOf));
	return links.filter((link) => !keys.has(keyOf(link)));
}

/**
 * 조각의 글 연결을 `current`에서 `wanted`로 바꾸고, 바뀐 것이 있는지 돌려준다. 새로 더하는 연결만 활성 글인지 확인하므로 이미
 * 저장된 연결은 글이 휴지통에 있거나 지워졌어도 유지할 수 있다.
 */
export async function replaceLinks(
	ctx: WriteContext,
	itemId: string,
	current: InboxEntryLink[],
	wanted: InboxEntryLink[],
): Promise<boolean> {
	const added = without(uniqueLinks(wanted), current);
	const removed = without(current, wanted);
	await requireActiveEntries(ctx, added);
	await deleteLinks(ctx.db, itemId, removed);
	await insertLinks(ctx.db, itemId, added);
	return added.length + removed.length > 0;
}
