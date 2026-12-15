import { defineWrite, MontiError, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { deleteRevisionById } from "../db/queries";
import { idInput } from "./inputs";

async function runDelete(input: z.infer<typeof idInput>, ctx: WriteContext): Promise<void> {
	const removed = await deleteRevisionById(ctx.db, input.id);
	if (!removed) throw new MontiError("NOT_FOUND", "이력을 찾을 수 없다");
}

/** `revisions.delete`: 이력 ID 한 건을 삭제한다. */
export const deleteOperation = defineWrite({ input: idInput, run: runDelete });
