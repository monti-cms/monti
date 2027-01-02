import { randomUUID } from "node:crypto";
import { type Selectable, sql } from "kysely";
import { z } from "zod";
import { lockFolderScope } from "../../db/locks";
import { readMediaUses } from "../../db/media-use-reindex";
import type { MediaTable, MediaUsesTable } from "../../db/types";
import { MontiError } from "../../engine/errors";
import { defineEffect, defineRead, defineWrite } from "../../engine/operation";
import type { EffectContext, ReadContext, StorageAdapter, WriteContext } from "../../engine/types";
import { MAX_INTEGER, uuidInput } from "../_shared/input";
import { containsPattern, type ListResult, pageOf, pageShape, searchInput } from "../_shared/list";
import { nextUpdatedAt } from "../_shared/updated-at";
import {
	addLooseFile,
	itemOf,
	lockActiveMedia,
	lockStorageKey,
	type MediaItem,
	rejectFolder,
	rejectRegisteredKey,
	rejectUnissuedKey,
	removeLooseFile,
	SHOWN,
	statOf,
	storageOf,
} from "./queries";
import { rejectUnreadyMediaUses } from "./use-guard";

/** 사람이 고치는 파일 정보: 표시 이름과 픽셀 크기. */
const fileInfoInput = {
	filename: z.string().min(1).optional(),
	width: z.number().int().positive().max(MAX_INTEGER).nullable().optional(),
	height: z.number().int().positive().max(MAX_INTEGER).nullable().optional(),
};

const startUploadInput = z.object({ mime_type: z.string(), size: z.number().int().nonnegative().max(MAX_INTEGER) });

/**
 * 새 키로 업로드 티켓을 발급한다. 그 키는 `create`가 등록할 때까지 업로드 티켓으로 `loose_files`에서 기다린다. 티켓
 * 발급은 롤백으로 되돌릴 수 없는 외부 효과라 엔진 트랜잭션 밖에서 실행한다.
 */
async function startUpload(input: z.infer<typeof startUploadInput>, ctx: EffectContext) {
	const storage = storageOf(ctx);
	const key = randomUUID();
	const ticket = await storage.ticket(key, { mime: input.mime_type, size: input.size });
	await addLooseFile(ctx, key, "upload");
	return { key, url: ticket.url, headers: ticket.headers };
}

const createInput = z.object({
	folder_id: uuidInput.nullable().optional(),
	key: z.string(),
	...fileInfoInput,
});

/**
 * 업로드 티켓으로 올라간 파일을 미디어로 등록한다. `mime_type`과 `size`는 스토리지의 값이고 `filename`을 생략하면 `key`다.
 * 키를 잠가 임시 파일 정리·같은 키의 등록과 겹치지 않게 한다. 이미 등록된 키는 `CONFLICT`, 발급받지 않았거나 삭제 대기 중인
 * 키는 `BAD_REQUEST`다. 폴더에 넣을 때는 `"media"` `scope` 잠금을 키보다 먼저 잡고 그 뒤에 폴더를 확인해, 겹친 폴더의
 * 휴지통 이동이 커밋된 뒤의 폴더를 본다. 영구 삭제와 같은 순서(`scope`, 키, 행)라 서로 기다리다 멈추지 않는다.
 */
async function createMedia(input: z.infer<typeof createInput>, ctx: WriteContext): Promise<MediaItem> {
	const storage = storageOf(ctx);
	if (typeof input.folder_id === "string") await lockFolderScope(ctx.db, "media");
	await lockStorageKey(ctx.db, input.key);
	await rejectRegisteredKey(ctx, input.key);
	await rejectUnissuedKey(ctx, input.key);
	const stat = await statOf(storage, input.key);
	if (typeof input.folder_id === "string") await rejectFolder(ctx, input.folder_id);
	const row = await ctx.db
		.insertInto("media")
		.values({
			id: randomUUID(),
			folder_id: input.folder_id ?? null,
			key: input.key,
			filename: input.filename ?? input.key,
			mime_type: stat.mime,
			size: stat.size,
			width: input.width ?? null,
			height: input.height ?? null,
		})
		.returning(SHOWN)
		.executeTakeFirstOrThrow();
	await removeLooseFile(ctx, input.key);
	return itemOf(row, storage);
}

const listInput = z.object({
	folder_id: uuidInput.nullable().optional(),
	search: searchInput.optional(),
	kind: z.enum(["image", "video", "audio", "file"]).optional(),
	sort: z.enum(["created_at", "updated_at", "filename", "size"]).optional(),
	...pageShape,
});

/** 일반 파일(`"file"`)이 아닌 종류들: `mime_type`의 앞부분이 그 이름인 파일. */
const MEDIA_KINDS = ["image", "video", "audio"];

/** 활성 미디어 가운데 폴더(`null`이면 루트)·파일 이름 검색어·파일 종류에 모두 맞는 것들. */
function filteredMedia(ctx: ReadContext, input: z.infer<typeof listInput>) {
	let query = ctx.db.selectFrom("media").where("trashed_at", "is", null);
	if (input.folder_id === null) query = query.where("folder_id", "is", null);
	if (typeof input.folder_id === "string") query = query.where("folder_id", "=", input.folder_id);
	if (input.search !== undefined) query = query.where("filename", "ilike", containsPattern(input.search));
	const { kind } = input;
	if (kind === "file") {
		for (const other of MEDIA_KINDS) query = query.where("mime_type", "not like", `${other}/%`);
	} else if (kind !== undefined) query = query.where("mime_type", "like", `${kind}/%`);
	return query;
}

/**
 * 조건에 맞는 활성 미디어를 `sort`(기본 올린 시각) `order`(기본 내림차순), 같으면 `id` 순으로 정렬해 페이지로 잘라 전체
 * 개수와 함께 돌려준다. 개수와 페이지를 한 SQL 문으로 함께 읽어 `READ COMMITTED` 트랜잭션 안에서도 같은 스냅샷을 본다.
 */
async function listMedia(input: z.infer<typeof listInput>, ctx: ReadContext): Promise<ListResult<MediaItem>> {
	const storage = storageOf(ctx);
	const { limit, offset } = pageOf(input);
	const sort = input.sort ?? "created_at";
	const order = input.order ?? "desc";
	const rows = await ctx.db
		.with("matched", () => filteredMedia(ctx, input).select(SHOWN))
		.with("counted", (qb) => qb.selectFrom("matched").select((eb) => eb.fn.countAll<string>().as("total")))
		.with("paged", (qb) =>
			qb.selectFrom("matched").select(SHOWN).orderBy(sort, order).orderBy("id").limit(limit).offset(offset),
		)
		.selectFrom("counted")
		.leftJoin("paged", (join) => join.onTrue())
		.select(["counted.total", ...SHOWN.map((column) => `paged.${column}` as const)])
		.orderBy(`paged.${sort}`, order)
		.orderBy("paged.id")
		.execute();
	const items = rows.flatMap(({ total: _, ...row }) =>
		row.id === null ? [] : [itemOf(row as Omit<Selectable<MediaTable>, "trashed_at">, storage)],
	);
	return { items, total: Number(rows[0]?.total ?? 0) };
}

const getInput = z.object({ id: uuidInput });

/** 미디어 1건과 그 미디어를 쓰는 곳들(`media_uses`). */
type MediaWithUses = MediaItem & { uses: Pick<MediaUsesTable, "source_kind" | "source_id" | "field_path">[] };

async function getMedia(input: z.infer<typeof getInput>, ctx: ReadContext): Promise<MediaWithUses> {
	const storage = storageOf(ctx);
	const row = await ctx.db
		.selectFrom("media")
		.select(SHOWN)
		.where("id", "=", input.id)
		.where("trashed_at", "is", null)
		.executeTakeFirst();
	if (row === undefined) throw new MontiError("NOT_FOUND", "No active media item has this id");
	const { ready, uses } = await readMediaUses(ctx.db, input.id);
	rejectUnreadyMediaUses(ready);
	return { ...itemOf(row, storage), uses };
}

const updateOneInput = z.strictObject({
	id: uuidInput,
	folder_id: uuidInput.nullable().optional(),
	key: z.string().optional(),
	...fileInfoInput,
});
const updateManyInput = z.strictObject({ ids: z.array(uuidInput).min(1), folder_id: uuidInput.nullable() });
const updateInput = z.union([updateOneInput, updateManyInput]);

/** 단건(`id`): 파일 정보를 고치거나 옮기거나 파일을 교체한다. 다건(`ids`): 한 폴더로 옮긴다. */
async function updateMedia(input: z.infer<typeof updateInput>, ctx: WriteContext): Promise<MediaItem | MediaItem[]> {
	return "ids" in input ? updateMany(input, ctx) : updateOne(input, ctx);
}

/**
 * 생략한 필드는 그대로이고, 바뀐 것이 있으면 `updated_at`을 뒤로 옮긴다. 새 `key`는 업로드 티켓이어야 하고 그 파일의
 * `mime_type`과 `size`를 가져오며, 이전 키는 더는 쓰지 않는 파일로 `loose_files`에서 기다린다. 새 키를 먼저 잠그고 미디어 행을 잠가, 같은 미디어의 동시 교체는 앞 교체가 끝난
 * 행을 보고 그 키를 임시 목록에 넣는다. 폴더를 바꿀 때(루트로 꺼낼 때도)는 `"media"` `scope` 잠금을 그보다 먼저 잡아,
 * 겹친 폴더의 휴지통 이동이 커밋된 뒤의 폴더와 미디어를 본다.
 */
async function updateOne(input: z.infer<typeof updateOneInput>, ctx: WriteContext): Promise<MediaItem> {
	const storage = storageOf(ctx);
	const { id, key, ...fields } = input;
	if (fields.folder_id !== undefined) await lockFolderScope(ctx.db, "media");
	if (key !== undefined) await lockStorageKey(ctx.db, key);
	const existing = await lockActiveMedia(ctx, id);
	if (typeof fields.folder_id === "string") await rejectFolder(ctx, fields.folder_id);
	const file = key !== undefined && key !== existing.key ? await fileOf(ctx, storage, key) : undefined;
	const changed = {
		folder_id: fields.folder_id !== existing.folder_id ? fields.folder_id : undefined,
		filename: fields.filename !== existing.filename ? fields.filename : undefined,
		width: fields.width !== existing.width ? fields.width : undefined,
		height: fields.height !== existing.height ? fields.height : undefined,
		...file,
	};
	// 실제로 바뀌는 값이 없으면 `updated_at`을 그대로 두고 바로 돌려준다.
	if (Object.values(changed).every((value) => value === undefined)) return itemOf(existing, storage);
	const row = await ctx.db
		.updateTable("media")
		.set({ ...changed, updated_at: nextUpdatedAt() })
		.where("id", "=", id)
		.returning(SHOWN)
		.executeTakeFirstOrThrow();
	// 키 교체는 DB 고유 제약을 통과한 뒤에만 임시 목록에 반영한다.
	if (file !== undefined) {
		await removeLooseFile(ctx, file.key);
		await addLooseFile(ctx, existing.key, "cleanup");
	}
	return itemOf(row, storage);
}

/**
 * 업로드 티켓으로 올라간 새 파일을 확인하고 파일과 함께 바뀌는 열들을 돌려준다. 등록과 같은 순서로 거절한다: 다른 미디어가
 * 이미 쓰는 키는 `CONFLICT`, 발급받지 않았거나 삭제 대기 중인 키는 `BAD_REQUEST`다.
 */
async function fileOf(
	ctx: WriteContext,
	storage: StorageAdapter,
	key: string,
): Promise<{ key: string; mime_type: string; size: number }> {
	await rejectRegisteredKey(ctx, key);
	await rejectUnissuedKey(ctx, key);
	const stat = await statOf(storage, key);
	return { key, mime_type: stat.mime, size: stat.size };
}

/**
 * `ids`를 모두 옮기고 `updated_at`을 뒤로 옮기거나 하나도 옮기지 않는다: 없거나 휴지통에 있는 것이 하나라도 있으면 이동
 * 전체를 거절한다. `"media"` `scope` 잠금 아래에서 폴더를 확인하고 아직 활성인 행만 옮겨, 겹친 폴더의 휴지통 이동·다른 다건
 * 이동이 커밋된 뒤의 상태를 본다.
 */
async function updateMany(input: z.infer<typeof updateManyInput>, ctx: WriteContext): Promise<MediaItem[]> {
	const storage = storageOf(ctx);
	await lockFolderScope(ctx.db, "media");
	if (input.folder_id !== null) await rejectFolder(ctx, input.folder_id);
	const ids = [...new Set(input.ids)];
	const updated_at = sql<Date>`case when folder_id is distinct from ${input.folder_id} then ${nextUpdatedAt()} else updated_at end`;
	const rows = await ctx.db
		.updateTable("media")
		.set({ folder_id: input.folder_id, updated_at })
		.where("id", "in", ids)
		.where("trashed_at", "is", null)
		.returning(SHOWN)
		.execute();
	if (rows.length !== ids.length) throw new MontiError("NOT_FOUND", "활성 미디어가 아닌 `id`가 있다");
	return rows.map((row) => itemOf(row, storage));
}

/** `media` 리소스: 스토리지에 올라간 파일과 그 파일 정보. */
export const media = {
	startUpload: defineEffect({ input: startUploadInput, sensitive: true, run: startUpload }),
	create: defineWrite({ input: createInput, run: createMedia }),
	list: defineRead({ input: listInput, run: listMedia }),
	get: defineRead({ input: getInput, run: getMedia }),
	update: defineWrite({ input: updateInput, run: updateMedia }),
};
