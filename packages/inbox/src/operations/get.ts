import { defineRead, MontiError, type ReadContext } from "@monti-cms/core";
import { findItems } from "../db/queries";
import type { InboxItem } from "../types";
import { itemOf } from "./doc";
import { idInput } from "./inputs";

/** `id`의 조각 상세. 없으면 `NOT_FOUND`다. */
export async function getItem(input: { id: string }, ctx: ReadContext): Promise<InboxItem> {
	const [row] = await findItems(ctx.db, [input.id]);
	if (row === undefined) throw new MontiError("NOT_FOUND", "조각을 찾을 수 없다");
	return itemOf(row);
}

/** `inbox.get`: 조각 하나를 본문까지 조회한다. */
export const getOperation = defineRead({ input: idInput, run: getItem });
