import { lockFolderScope } from "../../db/locks";
import { MontiError } from "../../engine/errors";
import type { WriteContext } from "../../engine/types";
import { guardCollectionWrite, registeredCollections } from "../schema/guard";
import { findEntryIn } from "./read";
import { tablesOf } from "./tables";
import type { Entry, Status } from "./types";

/**
 * 컬렉션 `name`의 글 `id`를 쓰기 전에 잡는 잠금: 그 컬렉션의 `scope` 잠금을 잡은 뒤 글 행을 이 트랜잭션이 끝날 때까지
 * 잠근다. 휴지통 이동·폴더 수정과 같은 순서로 잡아 서로 기다리다 멈추지 않는다. 없거나 휴지통에 있는 글인지는 잠근 뒤
 * 다시 읽는 쪽이 가린다. 행은 키를 바꾸지 않는 쓰기의 잠금(`FOR NO KEY UPDATE`)으로 잠근다: 다른 수정·휴지통 이동은
 * 기다리게 하되 이 글을 가리키는 관계의 외래 키 검사는 막지 않아, 서로를 참조하게 되는 두 글의 수정이 서로 기다리다 멈추지
 * 않는다.
 */
export async function lockEntry(ctx: WriteContext, name: string, id: string): Promise<void> {
	await lockFolderScope(ctx.db, name);
	await guardCollectionWrite(ctx, name);
	await tablesOf(ctx.db)
		.selectFrom(name)
		.select("id")
		.where("id", "=", id)
		.where("trashed_at", "is", null)
		.forNoKeyUpdate()
		.execute();
}

/** 컬렉션 목록을 읽은 뒤 테이블이 사라졌으면 고정 ID 탐색의 DB 오류를 스키마 충돌로 돌려준다. */
async function readEntryOwners<T>(read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (error) {
		if (typeof error === "object" && error !== null && "severity" in error && "code" in error && error.code === "42P01")
			throw new MontiError("CONFLICT", "글을 찾는 동안 스키마가 바뀌었다");
		throw error;
	}
}

/** 여러 글의 컬렉션과 휴지통 상태를 잠글 범위를 고르기 위한 고정 ID 조회로 얻는다. */
export async function scanEntryOwners(ctx: WriteContext, ids: string[], activeOnly = false) {
	const applied = await registeredCollections(ctx);
	const names = Object.keys(ctx.schema.collections);
	const owners: { id: string; name: string; trashed: boolean }[] = [];
	for (const name of names) {
		if (!applied.has(name)) continue;
		const query = tablesOf(ctx.db).selectFrom(name).select(["id", "trashed_at"]).where("id", "in", ids);
		const rows = await readEntryOwners(() => (activeOnly ? query.where("trashed_at", "is", null) : query).execute());
		for (const row of rows) owners.push({ id: String(row.id), name, trashed: row.trashed_at !== null });
	}
	return { owners, schemaChanged: applied.size !== names.length || names.some((name) => !applied.has(name)) };
}

/** 쓰기 전에 동적 필드가 아닌 고정 글 ID로 컬렉션을 찾는다. 이미 삭제된 컬렉션은 조회하지 않는다. */
export async function locateEntry(ctx: WriteContext, id: string): Promise<string> {
	const applied = await registeredCollections(ctx);
	const names = Object.keys(ctx.schema.collections);
	for (const name of names) {
		if (!applied.has(name)) continue;
		const row = await readEntryOwners(() =>
			tablesOf(ctx.db).selectFrom(name).select("id").where("id", "=", id).executeTakeFirst(),
		);
		if (row !== undefined) return name;
	}
	if (applied.size !== names.length || names.some((name) => !applied.has(name))) {
		throw new MontiError("CONFLICT", "현재 DB의 스키마가 바뀌었다");
	}
	throw new MontiError("NOT_FOUND", "글을 찾을 수 없다");
}

/** 고정 ID로 컬렉션을 찾고 잠근 뒤 적용된 스키마와 해당 글 사본만 읽는다. */
export async function findLockedEntry(
	ctx: WriteContext,
	key: { id: string; locale?: string },
	status: Status,
): Promise<Entry> {
	const name = await locateEntry(ctx, key.id);
	await lockEntry(ctx, name, key.id);
	return findEntryIn(ctx, name, key, status);
}
