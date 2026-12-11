import { sql } from "kysely";
import { z } from "zod";
import { lockFolderScope } from "../../db/locks";
import { MontiError } from "../../engine/errors";
import type { WriteContext } from "../../engine/types";
import { uuidInput } from "../_shared/input";
import { isMany, type Slot, slotsOf } from "./slots";
import { type Row, tablesOf } from "./tables";

export const replaceInput = z.object({ from_id: uuidInput, into_id: uuidInput });

/** 바꿀 참조: 컬렉션 `to`를 가리키는 관계 가운데 `from`을 가리키던 것이 `into`를 가리키게 된다. */
interface Swap {
	to: string;
	from: string;
	into: string;
}

/**
 * `from_id`와 `into_id`가 속한 컬렉션. 없는 글이나 휴지통에 있는 `into_id`는 거절하고(휴지통의 `from_id`는 받는다),
 * 같은 글이나 서로 다른 컬렉션의 글도 거절한다.
 */
async function collectionOfBoth(ctx: WriteContext, input: z.infer<typeof replaceInput>): Promise<string> {
	const found = new Map<string, { name: string; trashed: boolean }>();
	for (const name of Object.keys(ctx.schema.collections)) {
		const rows = await tablesOf(ctx.db)
			.selectFrom(name)
			.select(["id", "trashed_at"])
			.where("id", "in", [input.from_id, input.into_id])
			.execute();
		for (const row of rows) found.set(String(row.id), { name, trashed: row.trashed_at !== null });
	}
	const from = found.get(input.from_id);
	const into = found.get(input.into_id);
	if (from === undefined || into === undefined || into.trashed) {
		throw new MontiError("NOT_FOUND", "`from_id`와 `into_id`는 글이어야 하고 `into_id`는 활성 글이어야 한다");
	}
	if (input.from_id === input.into_id || from.name !== into.name) {
		throw new MontiError("BAD_REQUEST", "`from_id`와 `into_id`는 한 컬렉션의 서로 다른 두 글이어야 한다");
	}
	return from.name;
}

/** `from`을 `into`로 바꾼 목록. `into`는 처음 나온 자리에 하나만 남긴다. */
function swapIds(ids: unknown[], swap: Swap): unknown[] {
	const swapped = ids.map((id) => (id === swap.from ? swap.into : id));
	return swapped.filter((id, index) => id !== swap.into || swapped.indexOf(id) === index);
}

/** 참조가 바뀐 글 한 언어·상태 행. */
interface Touched {
	entry_id: string;
	locale: string;
	status: string;
}

function touchedOf(row: Row): Touched {
	return { entry_id: String(row.entry_id), locale: String(row.locale), status: String(row.status) };
}

/** 단건 관계 열 `column`에서 바꾸고, 바뀐 글 언어·상태 행들을 돌려준다. */
async function swapColumn(ctx: WriteContext, name: string, column: string, swap: Swap): Promise<Touched[]> {
	const rows = await tablesOf(ctx.db)
		.updateTable(`${name}_data`)
		.set({ [column]: swap.into })
		.where(column, "=", swap.from)
		.returning(["entry_id", "locale", "status"])
		.execute();
	return rows.map(touchedOf);
}

/** 다건 관계 `path`에서 `swap.from`을 가리키는 언어·상태 묶음들. 그 묶음들의 목록을 한 번에 읽어 바꿀 묶음을 고른다. */
async function referringGroups(ctx: WriteContext, name: string, path: string, swap: Swap): Promise<Row[]> {
	const db = tablesOf(ctx.db);
	const column = `${swap.to}_id`;
	const referring = db
		.selectFrom(`${name}_rels`)
		.select(["entry_id", "locale", "status"])
		.where("path", "=", path)
		.where(column, "=", swap.from);
	const rows = await db
		.selectFrom(`${name}_rels`)
		.select(["entry_id", "locale", "status", column])
		.where("path", "=", path)
		.where(sql<boolean>`(entry_id, locale, status) in (${referring})`)
		.orderBy("position")
		.execute();
	const groups = rows.map(({ entry_id, locale, status }) => ({ entry_id, locale, status }));
	return groups.filter((group, index) => groups.findIndex((other) => sameGroup(other, group)) === index);
}

function sameGroup(a: Row, b: Row): boolean {
	return a.entry_id === b.entry_id && a.locale === b.locale && a.status === b.status;
}

/**
 * 한 언어·상태(`group`)의 다건 관계 `path` 행들을 바꾼 목록으로 다시 쓴다. 지우면서 돌려받은 지금 목록을 바꾼다.
 * `position`은 0부터 다시 매긴다.
 */
async function rewriteGroup(ctx: WriteContext, name: string, group: Row, path: string, swap: Swap): Promise<void> {
	const db = tablesOf(ctx.db);
	const column = `${swap.to}_id`;
	const current = await db
		.deleteFrom(`${name}_rels`)
		.where("entry_id", "=", group.entry_id)
		.where("locale", "=", group.locale)
		.where("status", "=", group.status)
		.where("path", "=", path)
		.returning([column, "position"])
		.execute();
	const ids = current.sort((a, b) => Number(a.position) - Number(b.position)).map((row) => row[column]);
	const rows = swapIds(ids, swap).map((id, position) => ({ ...group, path, position, [column]: id }));
	// 빈 `values`는 SQL이 아니다: 그사이 목록이 비었으면 넣을 행도 없다.
	if (rows.length > 0) await db.insertInto(`${name}_rels`).values(rows).execute();
}

/** 바꿀 관계 하나: 컬렉션 `name`의 관계 자리와, 다건이면 읽은 때에 `swap.from`을 가리키던 묶음들. */
interface Change {
	name: string;
	slot: Slot;
	groups: Row[];
}

/**
 * `swap.to`를 가리키는 모든 관계 자리(조건부 하위, 여러 개 선택 포함)와 다건 자리의 바꿀 묶음들. 자리는 스키마가 정해 언제
 * 읽어도 같고, 묶음은 읽은 때의 것이다.
 */
async function changesOf(ctx: WriteContext, swap: Swap): Promise<Change[]> {
	const changes: Change[] = [];
	for (const [name, collection] of Object.entries(ctx.schema.collections)) {
		for (const slot of slotsOf(collection)) {
			if (slot.field.type !== "relation" || slot.field.to !== swap.to) continue;
			const groups = isMany(slot.field) ? await referringGroups(ctx, name, slot.path, swap) : [];
			changes.push({ name, slot, groups });
		}
	}
	return changes;
}

/** 관계 하나를 바꾸고 바뀐 글 언어들을 돌려준다. */
async function applyChange(ctx: WriteContext, change: Change, swap: Swap): Promise<Touched[]> {
	if (!isMany(change.slot.field)) return swapColumn(ctx, change.name, change.slot.column, swap);
	for (const group of change.groups) await rewriteGroup(ctx, change.name, group, change.slot.path, swap);
	return change.groups.map(touchedOf);
}

/** 한 글·언어에서 참조가 실제로 바뀐 상태들. */
interface TouchedLocale {
	name: string;
	entry_id: string;
	locale: string;
	draft: boolean;
	published: boolean;
}

/** 바뀐 행의 `updated_at`을 새 시각으로 쓴다. */
async function setUpdatedAt(
	ctx: WriteContext,
	item: TouchedLocale,
	status: "draft" | "published",
	at: Date,
): Promise<void> {
	await tablesOf(ctx.db)
		.updateTable(`${item.name}_data`)
		.set({ updated_at: at })
		.where("entry_id", "=", item.entry_id)
		.where("locale", "=", item.locale)
		.where("status", "=", status)
		.execute();
}

/**
 * 실제 바뀐 상태(`draft`·`published`)에 맞춰 새 시각을 정한다. 둘 다 바뀌고 이전 시각이 같았으면(`"published"`) 같은 새
 * 시각을 주어 상태를 지키고, 작업본이 더 뒤였으면(`"changed"`) 작업본이 계속 발행본보다 뒤에 있게 유지한다. 발행본만
 * 바뀐 `"changed"` 행은 여유가 있으면 작업본 잠금 시각을 건드리지 않고 발행본만 뒤로 옮긴다.
 */
function nextCopyTimes(
	draft: number | undefined,
	published: number | undefined,
	item: TouchedLocale,
	now: number,
): { draft?: number; published?: number } {
	if (item.draft && item.published && draft !== undefined && published !== undefined) {
		if (draft === published) {
			const both = Math.max(now, draft + 1);
			return { draft: both, published: both };
		}
		const nextPub = Math.max(now, published + 1);
		return { draft: Math.max(now, draft + 1, nextPub + 1), published: nextPub };
	}
	const out: { draft?: number; published?: number } = {};
	if (item.draft && draft !== undefined) out.draft = Math.max(now, draft + 1);
	if (item.published && published !== undefined) {
		const raw = Math.max(now, published + 1);
		if (draft === undefined || draft <= published) out.published = raw;
		else if (draft - published > 1) out.published = Math.min(raw, draft - 1);
		else {
			out.published = raw;
			out.draft = Math.max(out.draft ?? draft, raw + 1);
		}
	}
	return out;
}

/** 참조가 실제로 바뀐 한 글·언어의 `updated_at`을 갱신한다. */
async function touchCopies(ctx: WriteContext, item: TouchedLocale): Promise<void> {
	const rows = await tablesOf(ctx.db)
		.selectFrom(`${item.name}_data`)
		.select(["status", "updated_at"])
		.where("entry_id", "=", item.entry_id)
		.where("locale", "=", item.locale)
		.execute();
	const timeOf = (status: string) => {
		const row = rows.find((one) => one.status === status);
		return row === undefined ? undefined : (row.updated_at as Date).getTime();
	};
	const next = nextCopyTimes(timeOf("draft"), timeOf("published"), item, Date.now());
	if (next.draft !== undefined) await setUpdatedAt(ctx, item, "draft", new Date(next.draft));
	if (next.published !== undefined) await setUpdatedAt(ctx, item, "published", new Date(next.published));
}

/** 바뀐 행 목록을 `(컬렉션, 글, 언어)` 단위로 모아 `draft`·`published` 변경 여부를 합친다. */
function recordTouched(map: Map<string, TouchedLocale>, name: string, copy: Touched): void {
	const key = JSON.stringify([name, copy.entry_id, copy.locale]);
	const item = map.get(key) ?? { name, entry_id: copy.entry_id, locale: copy.locale, draft: false, published: false };
	if (copy.status === "draft") item.draft = true;
	if (copy.status === "published") item.published = true;
	map.set(key, item);
}

/**
 * `from_id`를 가리키던 모든 관계(조건부 하위, 여러 개 선택 포함)가 `into_id`를 가리키게 한다. 모든 언어의 작업본과
 * 발행본, 휴지통 글까지 고치고 `from_id`는 그대로 둔다. 실제로 바뀐 행은 `updated_at`을 뒤로 옮기고, `updated_ids`에는
 * 바뀐 글이 한 번씩 든다. 관계가 있는 컬렉션들의 `scope` 잠금을 이름 순으로 잡은 뒤 두 글을 다시 확인하고 바꿀 묶음을
 * 다시 골라, 잠금을 기다리는 동안 커밋된 글 수정이 `from_id`를 새로 넣은 묶음과 그사이 휴지통에 들어간 `into_id`를 놓치지
 * 않는다. 잠글 컬렉션은 처음 읽은 것과 같다.
 */
export async function replaceReferences(input: z.infer<typeof replaceInput>, ctx: WriteContext) {
	const swap = { to: await collectionOfBoth(ctx, input), from: input.from_id, into: input.into_id };
	const names = (await changesOf(ctx, swap)).map((change) => change.name);
	for (const name of [...new Set(names)].sort()) await lockFolderScope(ctx.db, name);
	await collectionOfBoth(ctx, input);
	const touched = new Map<string, TouchedLocale>();
	for (const change of await changesOf(ctx, swap)) {
		for (const copy of await applyChange(ctx, change, swap)) recordTouched(touched, change.name, copy);
	}
	for (const item of touched.values()) await touchCopies(ctx, item);
	const updated = new Set([...touched.values()].map((item) => item.entry_id));
	return { from_id: input.from_id, into_id: input.into_id, updated_ids: [...updated] };
}
