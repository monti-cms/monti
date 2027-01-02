import { reindexEntryMediaUses } from "../../db/entry-media-uses";
import type { MediaUsesTable } from "../../db/types";
import type { WriteContext } from "../../engine/types";
import type { Doc } from "../../rich-text/types";
import { bodyReferences, type References, rejectInactive } from "../entries/active";

/** `media_uses` 행을 쓰는 글·템플릿·플러그인 항목. */
interface UseSource {
	source_kind: MediaUsesTable["source_kind"];
	source_id: string;
}

/** `field_path`마다 참조하는 미디어 `id`들. 소문자로, 경로마다 한 번씩. */
type UsesByPath = Map<string, Set<string>>;

/** `refs`의 경로마다 그 미디어 `id`들. `refs`에는 미디어 필드와 본문 경로만 모은다. */
function usesOf(refs: References): UsesByPath {
	const uses: UsesByPath = new Map();
	for (const [field_path, { ids }] of refs) uses.set(field_path, ids);
	return uses;
}

/** 사용처가 참조하는 모든 미디어 `id`. 한 번씩. */
function idsOf(uses: UsesByPath): string[] {
	return [...new Set([...uses.values()].flatMap((pathIds) => [...pathIds]))];
}

/** 사용처의 `media_uses` 행을 지운다. */
export async function removeMediaUses(ctx: WriteContext, source: UseSource): Promise<void> {
	await ctx.db
		.deleteFrom("media_uses")
		.where("source_kind", "=", source.source_kind)
		.where("source_id", "=", source.source_id)
		.execute();
}

/** 사용처의 `media_uses` 행을 `uses`로 바꾼다. */
async function writeUses(ctx: WriteContext, source: UseSource, uses: UsesByPath): Promise<void> {
	await removeMediaUses(ctx, source);
	const rows = [...uses].flatMap(([field_path, pathIds]) =>
		[...pathIds].map((media_id) => ({ media_id, ...source, field_path })),
	);
	// 빈 `values`는 SQL이 아니다: 미디어가 없으면 행도 없다.
	if (rows.length > 0) await ctx.db.insertInto("media_uses").values(rows).execute();
}

/**
 * `uses`가 참조하는 미디어 행을 이 트랜잭션이 끝날 때까지 영구 삭제되지 않게 잠근다. 이미 지우는 중인 행은 그 삭제가 끝날
 * 때까지 기다려, 뒤이은 판정이 삭제된 뒤의 상태를 보게 한다. 영구 삭제처럼 `id` 순서로 잠가, 여러 미디어를 겹쳐 잠그는
 * 쓰기끼리 서로 기다리다 멈추지 않는다.
 */
async function lockUsedMedia(ctx: WriteContext, uses: UsesByPath): Promise<void> {
	const ids = idsOf(uses);
	// `in ()`는 SQL이 아니다: 참조가 없으면 잠글 것도 없다.
	if (ids.length === 0) return;
	await ctx.db.selectFrom("media").select("id").where("id", "in", ids).orderBy("id").forKeyShare().execute();
}

/**
 * 사용처의 `media_uses` 행을 `doc`이 `field_path`에서 참조하는 미디어로 바꾼다. 없는 미디어와 휴지통에 있는 미디어는
 * 거절하되, `kept`(고치기 전의 본문)에 이미 있던 미디어는 휴지통에 있어도 받는다.
 */
export async function replaceMediaUses(
	ctx: WriteContext,
	source: UseSource,
	field_path: string,
	doc: Doc,
	kept?: Doc,
): Promise<void> {
	const refs = bodyReferences(field_path, doc);
	await lockUsedMedia(ctx, usesOf(refs));
	await rejectInactive(ctx, refs, bodyReferences(field_path, kept));
	await writeUses(ctx, source, usesOf(refs));
}

/** 모든 언어의 작업본과 발행본을 공용 저장 사본 추출기로 교정한다. 복원도 같은 범위의 글을 한꺼번에 넘긴다. */
export async function recountEntryMediaUses(ctx: WriteContext, name: string, ids: string[]): Promise<void> {
	if (ids.length > 0) await reindexEntryMediaUses(ctx.db, [{ collection: name, ids }]);
}
