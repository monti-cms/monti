import { defineRead, type ReadContext } from "@monti-cms/core";
import type { z } from "zod";
import { countTags } from "../db/queries";
import type { InboxTagCount } from "../types";
import { tagCountInput } from "./inputs";

async function runTags(input: z.infer<typeof tagCountInput>, ctx: ReadContext): Promise<InboxTagCount[]> {
	return countTags(ctx.db, input.status);
}

/** `inbox.tags`: 태그마다 쓰는 조각 수를 많은 순으로 조회한다. */
export const tagsOperation = defineRead({ input: tagCountInput, run: runTags });
