import { defineRead, type ListResult, type ReadContext } from "@monti-cms/core";
import type { z } from "zod";
import { listRevisions } from "../db/queries";
import type { RevisionSummary } from "../types";
import { listInput } from "./inputs";

async function runList(input: z.infer<typeof listInput>, ctx: ReadContext): Promise<ListResult<RevisionSummary>> {
	return listRevisions(ctx.db, {
		entry_id: input.entry_id,
		locale: input.locale,
		order: input.order ?? "desc",
		limit: input.limit ?? 50,
		offset: input.offset ?? 0,
	});
}

/** `revisions.list`: 글의 발행 이력 요약 목록과 전체 개수를 조회한다. */
export const listOperation = defineRead({ input: listInput, run: runList });
