import { randomUUID } from "node:crypto";
import { z } from "zod";
import { lockFolderScope } from "../../db/locks";
import type { WriteContext } from "../../engine/types";
import { collectionOf, rejectLocale } from "../_shared/collection";
import { recountEntryMediaUses } from "../media/uses";
import { guardCollectionWrite } from "../schema/guard";
import { saveCopy } from "./copies";
import { dataShape, folderInput, slugInput } from "./inputs";
import { findEntryIn } from "./read";
import { tablesOf } from "./tables";
import type { Entry } from "./types";
import { checkData, rejectFolder, rejectTakenSlug } from "./validate";

export const createInput = z.object({
	collection: z.string(),
	locale: z.string(),
	slug: slugInput.optional(),
	folder_id: folderInput.optional(),
	...dataShape,
});

/**
 * 새 글과 그 원문 언어(`locale`) 작업본을 만들고, 그 글이 참조하는 미디어를 사용처에 기록한다. 컬렉션의 `scope` 잠금 아래에서
 * 폴더와 슬러그를 판정해, 겹친 생성·휴지통 이동이 커밋된 뒤의 상태를 본다.
 */
export async function createEntry(input: z.infer<typeof createInput>, ctx: WriteContext): Promise<Entry> {
	const name = input.collection;
	const collection = collectionOf(ctx, name);
	rejectLocale(ctx, input.locale);
	const folder_id = input.folder_id ?? null;
	await lockFolderScope(ctx.db, name);
	await guardCollectionWrite(ctx, name);
	const data = await checkData(ctx, collection, input);
	if (folder_id !== null) await rejectFolder(ctx, folder_id, name);
	const id = randomUUID();
	const slug = input.slug ?? null;
	await rejectTakenSlug(ctx, name, { id, locale: input.locale, slug }, "draft");
	await tablesOf(ctx.db).insertInto(name).values({ id, source_locale: input.locale, folder_id }).execute();
	await saveCopy(ctx, name, collection, { entry_id: id, locale: input.locale, status: "draft" }, { slug, data });
	await recountEntryMediaUses(ctx, name, collection, id);
	return findEntryIn(ctx, name, { id, locale: input.locale }, "draft");
}
