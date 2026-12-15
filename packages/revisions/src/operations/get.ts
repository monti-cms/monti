import { defineRead, MontiError, type ReadContext } from "@monti-cms/core";
import type { z } from "zod";
import { findRevisionById } from "../db/queries";
import type { Revision } from "../types";
import { idInput } from "./inputs";

async function runGet(input: z.infer<typeof idInput>, ctx: ReadContext): Promise<Revision> {
	const found = await findRevisionById(ctx.db, input.id);
	if (found === undefined) throw new MontiError("NOT_FOUND", "이력을 찾을 수 없다");
	return found;
}

/** `revisions.get`: 이력 ID로 발행 당시 스냅샷 전체를 조회한다. */
export const getOperation = defineRead({ input: idInput, run: runGet });
