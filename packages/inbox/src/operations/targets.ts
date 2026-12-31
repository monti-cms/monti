import { MontiError, type WriteContext } from "@monti-cms/core";
import { findItems, lockItems } from "../db/queries";
import type { StoredItem } from "../types";

/** 겹치지 않는 `ids`의 조각들을 잠근다. 하나라도 없으면 아무것도 바꾸기 전에 `NOT_FOUND`로 거절한다. */
export async function lockTargets(ctx: WriteContext, ids: string[]): Promise<void> {
	const locked = await lockItems(ctx.db, ids);
	if (locked.length < ids.length) throw new MontiError("NOT_FOUND", "조각을 찾을 수 없다");
}

/** 잠근 조각들을 `ids` 순서로 읽는다. 잠금을 기다리는 동안 커밋된 변경까지 보이도록 잠근 뒤 새 문장으로 읽는다. */
export async function readTargets(ctx: WriteContext, ids: string[]): Promise<StoredItem[]> {
	const rows = await findItems(ctx.db, ids);
	return ids.flatMap((id) => rows.filter((row) => row.id === id));
}
