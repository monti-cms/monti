import { defineWrite, MontiError, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { updateItem, updateStatus } from "../db/queries";
import type { InboxItem, InboxItemSummary, InboxStatus } from "../types";
import { columnsOf, pinnedAtOf, rejectEmpty, syncMediaUses } from "./content";
import { summaryOf } from "./doc";
import { getItem } from "./get";
import { updateInput } from "./inputs";
import { applyLinks, diffLinks, requireActiveEntries } from "./links";
import { lockTargets, readTargets } from "./targets";

type UpdateInput = z.infer<typeof updateInput>;
type UpdateOneInput = Extract<UpdateInput, { id: string }>;

/** `expected`를 주었는데 잠근 조각의 `updated_at`과 다르면, 읽어 둔 뒤 다른 수정이 저장된 것이라 거절한다. */
function rejectStale(expected: string | undefined, current: Date): void {
	if (expected !== undefined && new Date(expected).getTime() !== current.getTime()) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}

/** 보낸 항목만 바꾼다. 글 연결 검증을 먼저 마친 뒤 미디어 사용처와 연결을 반영해, 거절 시 부분 쓰기가 남지 않게 한다. */
async function updateOne(input: UpdateOneInput, ctx: WriteContext): Promise<InboxItem> {
	const { id } = input;
	await lockTargets(ctx, [id]);
	const [current] = await readTargets(ctx, [id]);
	rejectStale(input.expected_updated_at, current.updated_at);
	const pinned_at = pinnedAtOf(input.pinned, input.status ?? current.status, current.pinned_at);
	const columns = { ...columnsOf(input), pinned_at };
	rejectEmpty(columns, current);
	const { added, removed } = diffLinks(current.entries, input.entries ?? current.entries);
	await requireActiveEntries(ctx, added);
	await syncMediaUses(ctx, id, columns.body, current.body ?? undefined);
	const relinked = await applyLinks(ctx, id, added, removed);
	await updateItem(ctx.db, id, columns, relinked);
	return getItem({ id }, ctx);
}

/** 조각들을 모두 `status`로 바꾸고 받은 `ids` 순서대로 요약을 돌려준다. */
async function updateMany(ids: string[], status: InboxStatus, ctx: WriteContext): Promise<InboxItemSummary[]> {
	await lockTargets(ctx, ids);
	await updateStatus(ctx.db, ids, status);
	return (await readTargets(ctx, ids)).map(summaryOf);
}

async function runUpdate(input: UpdateInput, ctx: WriteContext): Promise<InboxItem | InboxItemSummary[]> {
	return "ids" in input ? updateMany(input.ids, input.status, ctx) : updateOne(input, ctx);
}

/** `inbox.update`: 조각 하나의 내용을 고치거나 여러 조각의 상태를 한 번에 바꾼다. */
export const updateOperation = defineWrite({ input: updateInput, run: runUpdate });
