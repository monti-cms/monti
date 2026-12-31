import { defineWrite, removePluginMediaUses, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { deleteItems } from "../db/queries";
import { deleteInput } from "./inputs";
import { lockTargets } from "./targets";

/** 조각들과 글 연결·미디어 사용처를 함께 지운다. 미디어와 그 파일은 다른 곳에서 다시 쓸 수 있도록 그대로 둔다. */
async function runDelete(input: z.infer<typeof deleteInput>, ctx: WriteContext): Promise<void> {
	const ids = "ids" in input ? input.ids : [input.id];
	await lockTargets(ctx, ids);
	for (const id of ids) await removePluginMediaUses(ctx, { source_kind: "inbox", source_id: id });
	await deleteItems(ctx.db, ids);
}

/** `inbox.delete`: 조각 하나 또는 여러 조각을 지운다. */
export const deleteOperation = defineWrite({ input: deleteInput, run: runDelete });
