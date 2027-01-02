import { z } from "zod";
import { lockFolderScope } from "../../db/locks";
import { nextRevision, revisionColumn } from "../../db/revision-storage";
import { MontiError } from "../../engine/errors";
import type { WriteContext } from "../../engine/types";
import { collectionOf } from "../_shared/collection";
import { uuidInput } from "../_shared/input";
import { nextUpdatedAt } from "../_shared/updated-at";
import { recountEntryMediaUses } from "../media/uses";
import { guardCollectionsWrite } from "../schema/guard";
import { saveCopy } from "./copies";
import { dataShape, folderInput, slugInput } from "./inputs";
import { findLockedEntry, scanEntryOwners } from "./locks";
import { findEntryIn } from "./read";
import { tablesOf } from "./tables";
import type { CopyKey, Entry, EntryData } from "./types";
import { checkData, type DataInput, rejectFolder, rejectTakenSlug } from "./validate";
import { entryVersionInput, rejectStaleVersion, withoutLegacyEntryGuards } from "./version-input";

const updateOneInput = z.object({
	id: uuidInput,
	locale: z.string().optional(),
	slug: slugInput.optional(),
	folder_id: folderInput.optional(),
	expected_version: entryVersionInput.optional(),
	...dataShape,
});

const moveInput = z.strictObject({ ids: z.array(uuidInput).nonempty(), folder_id: folderInput });

export const updateInput = withoutLegacyEntryGuards(z.union([updateOneInput, moveInput]));

/** 작업본의 슬러그를 바꾸고, 필드·본문(`data`)이 있으면 작업본을 통째로 교체한다. 어느 쪽이든 `updated_at`을 뒤로 옮긴다. */
async function writeDraft(
	ctx: WriteContext,
	name: string,
	key: CopyKey,
	slug: string | null,
	data: EntryData | undefined,
): Promise<void> {
	if (data !== undefined) return saveCopy(ctx, name, collectionOf(ctx, name), key, { slug, data });
	await tablesOf(ctx.db)
		.updateTable(`${name}_data`)
		.set({ slug, updated_at: nextUpdatedAt(), [revisionColumn]: nextRevision() })
		.where("entry_id", "=", key.entry_id)
		.where("locale", "=", key.locale)
		.where("status", "=", key.status)
		.execute();
}

/** 저장할 `fields`·`body`: 둘 중 생략한 쪽은 작업본의 것을 그대로 둔다. */
function patchOf(input: DataInput, existing: EntryData): DataInput {
	return {
		fields: input.fields === undefined ? existing.fields : input.fields,
		body: input.body === undefined ? existing.body : input.body,
	};
}

/**
 * 활성 글의 `locale`(생략하면 원문 언어) 작업본의 슬러그와 필드·본문, 글 전체의 폴더를 바꾼다. `fields`를 주면 필드
 * 값 전체를, `body`를 주면 본문을 교체하고 생략한 쪽은 그대로 두며, 둘 중 하나라도 주면 모든 언어 기준으로 미디어
 * 사용처를 다시 센다. 그 작업본의 같은 경로에 이미 있던 참조는 대상이 휴지통에 있어도 그대로 둘 수 있다. 발행본은
 * 건드리지 않는다. 글을 잠근 뒤의 작업본에 덧붙여 쓰므로 겹친 다른 수정이 저장한 것을 잃지 않는다. 슬러그·필드·본문을
 * 고치면 작업본 `updated_at`을 뒤로 옮기고, 폴더만 옮기면 그대로 둔다. `expected_version`이 잠근 작업본과 다르면 거절한다.
 */
async function updateOne(input: z.infer<typeof updateOneInput>, ctx: WriteContext): Promise<Entry> {
	const existing = await findLockedEntry(ctx, { id: input.id, locale: input.locale }, "draft");
	rejectStaleVersion(input.expected_version, existing.version);
	const { id, locale, collection: name } = existing;
	const collection = collectionOf(ctx, name);
	const replaces = input.fields !== undefined || input.body !== undefined;
	const data = replaces ? await checkData(ctx, collection, patchOf(input, existing), existing) : undefined;
	if (typeof input.folder_id === "string") await rejectFolder(ctx, input.folder_id, name);
	const slug = input.slug === undefined ? existing.slug : input.slug;
	await rejectTakenSlug(ctx, name, { id, locale, slug }, "draft");
	if (input.slug !== undefined || data !== undefined) {
		await writeDraft(ctx, name, { entry_id: id, locale, status: "draft" }, slug, data);
	}
	if (input.folder_id !== undefined) {
		await tablesOf(ctx.db).updateTable(name).set({ folder_id: input.folder_id }).where("id", "=", id).execute();
	}
	if (data !== undefined) await recountEntryMediaUses(ctx, name, collection, id);
	return findEntryIn(ctx, name, { id, locale }, "draft");
}

/**
 * 컬렉션마다 `ids` 가운데 그 컬렉션의 활성 글들. 하나라도 활성 글이 아니면 거절한다. 잠그지 않고 읽어 잠글 컬렉션을 고르는
 * 데만 쓴다: 그 뒤 휴지통에 들어간 글은 쓰는 쪽이 가린다.
 */
async function activeOwners(ctx: WriteContext, ids: string[]): Promise<Map<string, string[]>> {
	const { owners: rows, schemaChanged } = await scanEntryOwners(ctx, ids, true);
	if (rows.length !== ids.length) {
		if (schemaChanged) throw new MontiError("CONFLICT", "현재 DB의 스키마가 바뀌었다");
		throw new MontiError("NOT_FOUND", "활성 글이 아닌 `id`가 있다");
	}
	const owners = new Map<string, string[]>();
	for (const row of rows) {
		const group = owners.get(row.name) ?? [];
		group.push(row.id);
		owners.set(row.name, group);
	}
	return owners;
}

/**
 * 활성 글들을 그 컬렉션의 활성 폴더 하나로, `folder_id: null`이면 루트로 옮긴다. 컬렉션마다 이름 순으로 `scope` 잠금을
 * 잡아 폴더 수정·휴지통 이동과 서로 기다리다 멈추지 않는다. 잠금을 기다리는 동안 겹친 폴더의 휴지통 이동이 글을 함께 보냈을
 * 수 있어 아직 활성인 글만 옮기고, 옮기지 못한 글이 있으면 이동 전체를 거절한다.
 */
async function moveEntries(input: z.infer<typeof moveInput>, ctx: WriteContext) {
	const owners = await activeOwners(ctx, [...new Set(input.ids)]);
	const moved = [];
	const names = [...owners.keys()].sort();
	for (const name of names) await lockFolderScope(ctx.db, name);
	await guardCollectionsWrite(ctx, names);
	for (const name of names) {
		const ids = owners.get(name) as string[];
		if (input.folder_id !== null) await rejectFolder(ctx, input.folder_id, name);
		const rows = await tablesOf(ctx.db)
			.updateTable(name)
			.set({ folder_id: input.folder_id })
			.where("id", "in", ids)
			.where("trashed_at", "is", null)
			.returning(["id", "folder_id"])
			.execute();
		if (rows.length !== ids.length) throw new MontiError("NOT_FOUND", "활성 글이 아닌 `id`가 있다");
		moved.push(...rows.map((row) => ({ id: String(row.id), folder_id: row.folder_id as string | null })));
	}
	return moved;
}

/** `id`로 글 하나의 작업본을, `ids`로 여러 글의 폴더 이동을. */
export async function updateEntries(input: z.infer<typeof updateInput>, ctx: WriteContext) {
	return "ids" in input ? moveEntries(input, ctx) : updateOne(input, ctx);
}
