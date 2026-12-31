import { defineRead, type ListResult, type ReadContext } from "@monti-cms/core";
import type { z } from "zod";
import { listItems } from "../db/queries";
import type { InboxItemSummary } from "../types";
import { summaryOf } from "./doc";
import { listInput } from "./inputs";

async function runList(input: z.infer<typeof listInput>, ctx: ReadContext): Promise<ListResult<InboxItemSummary>> {
	const { items, total } = await listItems(ctx.db, {
		...input,
		sort: input.sort ?? "created_at",
		order: input.order ?? "desc",
		limit: input.limit ?? 50,
		offset: input.offset ?? 0,
	});
	return { items: items.map(summaryOf), total };
}

/** `inbox.list`: 조건에 맞는 조각의 요약 목록과 전체 개수를 조회한다. */
export const listOperation = defineRead({ input: listInput, run: runList });
