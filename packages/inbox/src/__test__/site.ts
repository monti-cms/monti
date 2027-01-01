import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	type BlockDefinition,
	type Database,
	type Doc,
	type Monti,
	migrateMonti,
	type Plugin,
	type Schema,
	type StorageAdapter,
	startMonti,
} from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { inbox, inboxOf } from "../plugin";
import type { InboxClient, InboxDatabase, InboxEntryLink } from "../types";
import { codeOf, createTestDatabase, gate, holdingAfter, settledOrWaiting } from "./database";

/** 본문이 꺼진 두 컬렉션(`posts`, `notes`)과 본문이 켜진 컬렉션(`articles`)이 있는 테스트 사이트 스키마. */
export const siteSchema: Schema = {
	locales: ["ko"],
	collections: {
		posts: { fields: { title: { type: "text" } } },
		notes: { fields: { title: { type: "text" } } },
		articles: { fields: { title: { type: "text" } }, body: true },
	},
};

/** 업로드를 모두 받아 주는 메모리 저장소. */
export function memoryStorage(): StorageAdapter {
	const files = new Map<string, { mime: string; size: number }>();
	return {
		async ticket(key, info) {
			files.set(key, info);
			return { url: `memory://upload/${key}`, headers: {} };
		},
		async stat(key) {
			return files.get(key) ?? null;
		},
		url(key) {
			return `memory://${key}`;
		},
		async remove(key) {
			files.delete(key);
		},
	};
}

export interface Site {
	db: Kysely<Database>;
	monti: Monti;
	inbox: InboxClient;
	/** 같은 DB에 `db` 연결, `plugins`, 커스텀 블록 `blocks`로 엔진을 하나 더 띄운다. */
	engine: (options?: { db?: Kysely<Database>; plugins?: Plugin[]; blocks?: BlockDefinition[] }) => Monti;
	close: () => Promise<void>;
}

/** 새 DB에 `inbox()`가 등록된 개발 서버 엔진을 띄운다. `storage`를 주지 않으면 미디어 저장소가 없는 사이트다. */
export async function openSite(storage?: StorageAdapter): Promise<Site> {
	const { db, drop } = await createTestDatabase();
	const dir = await mkdtemp(path.join(tmpdir(), "monti-inbox-"));
	const schemaFile = path.join(dir, "monti.schema.ts");
	const configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default ${JSON.stringify(siteSchema)};\n`);
	await writeFile(configFile, 'export default { name: "테스트 사이트", dev: true };\n');
	const plugin = inbox();
	const base = { name: "테스트 사이트", dev: true, storage };
	await migrateMonti({ db, schema: siteSchema, config: { ...base, plugins: [plugin] } });
	const engine: Site["engine"] = (options = {}) =>
		startMonti({
			db: options.db ?? db,
			schema: siteSchema,
			config: { ...base, blocks: options.blocks, plugins: options.plugins ?? [plugin] },
			schemaFile,
			configFile,
		});
	const monti = engine();
	const close = async () => {
		await drop();
		await rm(dir, { recursive: true, force: true });
	};
	return { db, monti, inbox: inboxOf(monti), engine, close };
}

/** `inbox` 스키마 테이블까지 아는 연결. */
export function inboxDb(db: Kysely<Database>) {
	return db.$extendTables<InboxDatabase>();
}

/** `inbox.items`의 모든 행, 만든 순서대로. */
export function itemRows(db: Kysely<Database>) {
	return inboxDb(db).selectFrom("inbox.items").selectAll().orderBy("created_at").orderBy("id").execute();
}

/** `inbox.item_entries`의 모든 연결. */
export function linkRows(db: Kysely<Database>) {
	return inboxDb(db)
		.selectFrom("inbox.item_entries")
		.select(["item_id", "collection", "entry_id", "used_at"])
		.execute();
}

/** 본문이 켜진 컬렉션(`articles`)이나 `collection`의 모든 글 ID. 휴지통에 있는 글도 담는다. */
export async function entryIds(db: Kysely<Database>, collection = "articles"): Promise<string[]> {
	const { rows } = await sql<{ id: string }>`select id from ${sql.table(collection)}`.execute(db);
	return rows.map((row) => row.id);
}

/** `media_uses`의 모든 행. */
export function useRows(db: Kysely<Database>) {
	return db.selectFrom("media_uses").selectAll().execute();
}

/** `collection`에 글 하나를 만들어 아직 쓰지 않은 그 연결을 돌려준다. */
export async function newEntry(monti: Monti, collection = "posts", folder_id?: string): Promise<InboxEntryLink> {
	const entry = await monti.entries.create({ collection, locale: "ko", folder_id, fields: { title: "글" } });
	return { collection, entry_id: entry.id, used_at: null };
}

/** 휴지통에 들어간 글 하나의 연결. */
export async function trashedEntry(monti: Monti): Promise<InboxEntryLink> {
	const link = await newEntry(monti);
	await monti.trash.move({ id: link.entry_id });
	return link;
}

/** 이미지 하나를 올려 등록하고 그 미디어 ID를 돌려준다. */
export async function newMedia(monti: Monti): Promise<string> {
	const ticket = await monti.media.startUpload({ mime_type: "image/png", size: 64 });
	return (await monti.media.create({ key: ticket.key, filename: "사진.png" })).id;
}

/** 휴지통에 들어간 미디어 하나의 ID. */
export async function trashedMedia(monti: Monti): Promise<string> {
	const id = await newMedia(monti);
	await monti.trash.move({ id });
	return id;
}

type Blocks = Doc["blocks"];

/** 새 `id`가 붙은 블록 하나. */
export function block(type: string, rest: Partial<Blocks[number]> = {}): Blocks[number] {
	return { id: randomUUID(), type, ...rest };
}

/** 글자 조각들로 된 문단 하나. */
export function paragraph(...texts: string[]): Blocks[number] {
	return block("paragraph", { content: texts.map((text) => ({ type: "text", text })) });
}

/** `mediaId`를 가리키는 이미지 하나만 담은 본문. */
export function imageDoc(mediaId: string): Doc {
	return { blocks: [block("image", { attrs: { mediaId } })] };
}

/**
 * 두 쓰기를 겹치게 한다. `first`는 SQL이 `pattern`에 맞는 첫 문장을 실행한 직후 트랜잭션을 연 채 멈추고, 그동안 시작한 `second`가
 * 끝나거나 잠금을 기다리면 이어 간다. 두 쓰기가 끝난 오류 코드(성공은 null)를 시작한 순서대로 돌려준다.
 */
export async function overlap(
	site: Site,
	pattern: RegExp,
	first: (inbox: InboxClient, monti: Monti) => Promise<unknown>,
	second: () => Promise<unknown>,
): Promise<[string | null, string | null]> {
	const held = gate();
	const holding = site.engine({ db: holdingAfter(site.db, pattern, held.pass) });
	const firstRun = codeOf(first(inboxOf(holding), holding));
	const reached = await Promise.race([held.reached.then(() => true), firstRun.then(() => false)]);
	// 멈추지 않고 끝나면 경합 검사가 조용히 순차 검사가 되므로 실패시킨다.
	if (!reached) throw new Error(`첫 쓰기가 멈추지 않고 끝났다: ${await firstRun}`);
	const secondRun = codeOf(second());
	await settledOrWaiting(site.db, secondRun);
	held.open();
	return [await firstRun, await secondRun];
}
