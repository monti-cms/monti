import { defineWrite, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { findActiveMedia, insertLinks, updateItem } from "../db/queries";
import type { ItemColumns, PromoteResult, PromoteWarning, StoredItem } from "../types";
import { summaryOf } from "./doc";
import { promoteInput } from "./inputs";
import { mediaIdsOf, mergeItems } from "./merge";
import { lockTargets, readTargets } from "./targets";

type PromoteInput = z.infer<typeof promoteInput>;

/** 초안에 넘길 본문과 경고. 본문이 없으면 `undefined`다. */
interface Draft {
	body?: unknown;
	warnings: PromoteWarning[];
}

/** 컬렉션이 본문을 쓰는지. 스키마에 없는 컬렉션은 글을 만드는 코어가 거절한다. */
function takesBody(ctx: WriteContext, collection: string): boolean {
	const { collections } = ctx.schema;
	return Object.hasOwn(collections, collection) && collections[collection].body === true;
}

/**
 * 초안의 본문을 정한다. 직접 쓴 본문은 그대로 넘겨 코어가 검사하게 한다. 본문을 쓰지 않는 컬렉션이면 조각의 내용을 버렸다고
 * 알린다: 조각에는 제목·링크·본문 중 하나가 꼭 있어 버릴 내용도 늘 있다.
 */
async function draftOf(input: PromoteInput, items: StoredItem[], ctx: WriteContext): Promise<Draft> {
	if (input.body !== undefined) return { body: input.body, warnings: [] };
	if (!takesBody(ctx, input.collection)) return { warnings: [{ kind: "dropped_body" }] };
	const activeMedia = await findActiveMedia(ctx.db, items.flatMap(mediaIdsOf));
	return mergeItems(items, activeMedia, ctx.config);
}

/**
 * 조각들을 잠근 채 새 초안을 만들고 연결한다. 초안 만들기는 거절될 수 있으므로 조각을 바꾸기 전에 끝낸다. 본문을 옮기지 못한
 * 조각은 놓치지 않도록 보관하지 않는다.
 */
async function runPromote(input: PromoteInput, ctx: WriteContext): Promise<PromoteResult> {
	const { ids, archive = true, collection, locale, slug, folder_id, fields } = input;
	await lockTargets(ctx, ids);
	const { body, warnings } = await draftOf(input, await readTargets(ctx, ids), ctx);
	const entry = await ctx.core.entries.create({ collection, locale, slug, folder_id, fields, body });
	const skipped = warnings.flatMap((warning) => (warning.kind === "incompatible_body" ? [warning.item_id] : []));
	for (const id of ids) {
		const columns: ItemColumns = archive && !skipped.includes(id) ? { status: "archived", pinned_at: null } : {};
		await insertLinks(ctx.db, id, [{ collection, entry_id: entry.id }]);
		await updateItem(ctx.db, id, columns, true);
	}
	return { entry, items: (await readTargets(ctx, ids)).map(summaryOf), warnings };
}

/** `inbox.promote`: 조각들을 합쳐 새 글의 초안을 만들고, 조각들을 그 글에 연결해 보관한다. */
export const promoteOperation = defineWrite({ input: promoteInput, run: runPromote });
