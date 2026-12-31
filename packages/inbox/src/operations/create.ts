import { randomUUID } from "node:crypto";
import { defineWrite, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { insertItem, insertLinks } from "../db/queries";
import type { InboxItem } from "../types";
import { columnsOf, rejectEmpty, syncMediaUses } from "./content";
import { getItem } from "./get";
import { createInput } from "./inputs";
import { requireActiveEntries, uniqueLinks } from "./links";

/**
 * 조각과 글 연결, 미디어 사용처를 한 트랜잭션에 저장한다. 영구 삭제가 미디어 다음에 글을 잠그므로 같은 순서로 잠가, 서로
 * 기다리다 멈추지 않는다.
 */
async function createItem(input: z.infer<typeof createInput>, ctx: WriteContext): Promise<InboxItem> {
	const id = randomUUID();
	const columns = columnsOf(input);
	const links = uniqueLinks(input.entries ?? []);
	rejectEmpty(columns, { title: null, link_url: null, body: null });
	await syncMediaUses(ctx, id, columns.body);
	await requireActiveEntries(ctx, links);
	await insertItem(ctx.db, id, columns);
	await insertLinks(ctx.db, id, links);
	return getItem({ id }, ctx);
}

/** `inbox.create`: 제목·링크·본문 중 하나 이상이 있는 조각을 만든다. */
export const createOperation = defineWrite({ input: createInput, run: createItem });
