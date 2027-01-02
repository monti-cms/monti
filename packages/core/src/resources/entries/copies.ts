import { sql } from "kysely";
import { nextRevision, publishedFromRevisionColumn, revisionColumn } from "../../db/revision-storage";
import type { CollectionSchema, WriteContext } from "../../engine/types";
import { nextUpdatedAt } from "../_shared/updated-at";
import { encodeData } from "./encode";
import { tablesOf } from "./tables";
import type { CopyKey, EntryData } from "./types";

/** 한 언어·상태에 저장할 것. */
export interface CopyValues {
	slug: string | null;
	data: EntryData;
	published_at?: Date | string | null;
	/** 발행본이 작업본에서 그대로 옮겨 받는 시각. */
	stamps?: { created_at: Date; updated_at: Date };
	/** 발행본이 동기화한 작업본 revision. 작업본은 null이다. */
	publishedFromRevision?: string;
}

/**
 * 글 한 언어·상태의 `<collection>_data` 행을 만들거나 통째로 바꾸고, 그 키의 `<collection>_rels` 행을 다건 참조 값으로
 * 갈아 끼운다. `translation_seen`은 처음 만들 때 `{}`이고 바꿀 때는 그대로 둔다. `stamps`를 주면 그 시각을 그대로 쓰고,
 * 생략하면 새 행은 지금 시각으로 만들고 있던 행은 `created_at`을 두고 `updated_at`만 뒤로 옮긴다.
 */
export async function saveCopy(
	ctx: WriteContext,
	name: string,
	collection: CollectionSchema,
	key: CopyKey,
	values: CopyValues,
): Promise<void> {
	const db = tablesOf(ctx.db);
	const { columns, rels } = encodeData(collection, values.data);
	const row = {
		...columns,
		slug: values.slug,
		published_at: values.published_at ?? null,
		[publishedFromRevisionColumn]: values.publishedFromRevision ?? null,
	};
	const stamps = values.stamps ?? { updated_at: nextUpdatedAt(`${name}_data.updated_at`) };
	await db
		.insertInto(`${name}_data`)
		.values({ ...key, ...row, ...values.stamps, [revisionColumn]: nextRevision() })
		.onConflict((conflict) =>
			conflict
				.columns(["entry_id", "locale", "status"])
				.doUpdateSet({ ...row, ...stamps, [revisionColumn]: sql.ref(`excluded.${revisionColumn}`) }),
		)
		.execute();
	await db
		.deleteFrom(`${name}_rels`)
		.where("entry_id", "=", key.entry_id)
		.where("locale", "=", key.locale)
		.where("status", "=", key.status)
		.execute();
	// 빈 `values`는 SQL이 아니다: 다건 참조가 없으면 넣을 행도 없다.
	if (rels.length > 0)
		await db
			.insertInto(`${name}_rels`)
			.values(rels.map((rel) => ({ ...key, ...rel })))
			.execute();
}
