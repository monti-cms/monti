import { MontiError, type WriteContext } from "@monti-cms/core";
import { deleteLinks, insertLinks, lockActiveEntries, markLinks } from "../db/queries";
import type { InboxEntryLink, InboxEntryLinkInput } from "../types";

/** 글 연결의 변경: 더할 것, 뺄 것, 그대로 이어 둔 채 사용 표시(`used`)만 바꿀 것. */
interface LinkChanges {
	added: InboxEntryLinkInput[];
	removed: InboxEntryLinkInput[];
	marked: InboxEntryLinkInput[];
}

const keyOf = (link: InboxEntryLinkInput) => `${link.collection}:${link.entry_id}`;

/** 겹치는 연결은 하나만 남긴다. */
export function uniqueLinks(links: InboxEntryLinkInput[]): InboxEntryLinkInput[] {
	return [...new Map(links.map((link) => [keyOf(link), link])).values()];
}

/**
 * 새로 연결할 글이 모두 스키마에 있는 컬렉션의 활성 글인지 확인하고, 이 트랜잭션이 끝날 때까지 휴지통 이동과 영구 삭제를 막는다.
 * 겹친 쓰기끼리 서로 기다리다 멈추지 않도록 컬렉션 이름 순으로 잠근다.
 */
export async function requireActiveEntries(ctx: WriteContext, links: InboxEntryLinkInput[]): Promise<void> {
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
function without(links: InboxEntryLinkInput[], others: InboxEntryLinkInput[]): InboxEntryLinkInput[] {
	const keys = new Set(others.map(keyOf));
	return links.filter((link) => !keys.has(keyOf(link)));
}

/** `link`가 이미 있는 연결의 사용 표시를 바꾸는지. 표시를 생략했거나 저장된 것과 같으면 바꾸지 않는다. */
function changesUse({ used, ...link }: InboxEntryLinkInput, current: InboxEntryLink[]): boolean {
	const stored = current.find((other) => keyOf(other) === keyOf(link));
	return stored !== undefined && used !== undefined && used !== (stored.used_at !== null);
}

/** `current`에서 `wanted`로 바꿀 때의 연결 변경. 겹쳐 적은 연결은 하나로 본다. */
export function diffLinks(current: InboxEntryLink[], wanted: InboxEntryLinkInput[]): LinkChanges {
	const links = uniqueLinks(wanted);
	return {
		added: without(links, current),
		removed: without(current, links),
		marked: links.filter((link) => changesUse(link, current)),
	};
}

/** 계산해 둔 연결 변경을 반영하고 실제로 바뀐 것이 있는지 돌려준다. */
export async function applyLinks(
	ctx: WriteContext,
	itemId: string,
	{ added, removed, marked }: LinkChanges,
): Promise<boolean> {
	await deleteLinks(ctx.db, itemId, removed);
	await insertLinks(ctx.db, itemId, added);
	for (const used of [true, false]) {
		const links = marked.filter((link) => link.used === used);
		await markLinks(ctx.db, itemId, links, used);
	}
	return added.length + removed.length + marked.length > 0;
}
