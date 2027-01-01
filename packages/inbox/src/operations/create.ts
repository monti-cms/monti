import { randomUUID } from "node:crypto";
import { defineWrite, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { insertItem, insertLinks } from "../db/queries";
import type { InboxItem } from "../types";
import { columnsOf, pinnedAtOf, rejectEmpty, syncMediaUses } from "./content";
import { getItem } from "./get";
import { createInput } from "./inputs";
import { requireActiveEntries, uniqueLinks } from "./links";

/**
 * 조각과 글 연결, 미디어 사용처를 한 트랜잭션에 저장한다. 읽기 전용 활성 글 검증을 먼저 끝내, 바깥 트랜잭션이 `BAD_REQUEST`를
 * 잡아도 미디어 사용처가 먼저 남지 않게 한다. `lockActiveEntries`는 활성 행만 잠그므로 휴지통 영구 삭제와 겹치지 않는다.
 */
async function createItem(input: z.infer<typeof createInput>, ctx: WriteContext): Promise<InboxItem> {
	const id = randomUUID();
	const columns = { ...columnsOf(input), pinned_at: pinnedAtOf(input.pinned, input.status ?? "inbox", null) };
	const links = uniqueLinks(input.entries ?? []);
	rejectEmpty(columns, { title: null, link_url: null, body: null });
	await requireActiveEntries(ctx, links);
	await syncMediaUses(ctx, id, columns.body);
	await insertItem(ctx.db, id, columns);
	await insertLinks(ctx.db, id, links);
	return getItem({ id }, ctx);
}

/** `inbox.create`: 제목·링크·본문 중 하나 이상이 있는 조각을 만든다. */
export const createOperation = defineWrite({ input: createInput, run: createItem });
