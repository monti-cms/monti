import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { type Kysely, sql } from "kysely";
import { migrate } from "../db/migrate";
import { initial } from "../db/migrations/0001-initial";
import type { Database } from "../db/types";
import type { CollectionSchema, FieldSchema, MontiClient, Schema } from "../engine/types";
import type { entries } from "../resources/entries/entries";
import type { Entry } from "../resources/entries/types";
import { codeOf } from "./race";

type Row = Record<string, unknown>;
type EntryClient = MontiClient<{ entries: typeof entries }>;

/** 물리 열이 같거나 다르게 바뀔 수 있는 저장 의미를 가진 스키마. */
export const versionSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		topics: { fields: { name: { type: "text" } } },
		other: { fields: { name: { type: "text" } } },
		notes: { fields: { name: { type: "text" } } },
		posts: {
			body: true,
			fields: {
				keep: { type: "text", required: false },
				old: { type: "text" },
				flag: { type: "boolean" },
				choice: { type: "select", options: ["a", "b"], many: false },
				single: { type: "relation", to: "topics", many: false },
				many: { type: "relation", to: "topics", many: true },
				stableMany: { type: "relation", to: "topics", many: true },
				cover: { type: "media", many: false },
				layout: {
					type: "conditional",
					options: {
						one: { fields: { target: { type: "relation", to: "topics", many: true }, text: { type: "text" } } },
						two: { fields: { note: { type: "text" } } },
					},
				},
			},
		},
	},
};

export function postsSchema(change: (posts: CollectionSchema) => void): Schema {
	const next = structuredClone(versionSchema);
	change(next.collections.posts);
	return next;
}

function removeField(field: string): Schema {
	return postsSchema(({ fields }) => {
		delete fields[field];
	});
}

/** 사용자 필드와 조건부 하위 사용자 키가 내부 버전 이름과 겹치지 않는 구형 스키마. */
export const legacyVersionSchema = postsSchema(({ fields }) => {
	for (const name of ["version", "revision", "schema_epoch"]) fields[name] = { type: "text" };
	const layout = fields.layout;
	if (layout.type === "conditional")
		for (const name of ["version", "revision", "schema_epoch"]) layout.options.one.fields[name] = { type: "text" };
});
export async function prepareLegacyCopies(db: Kysely<Database>) {
	await migrate(db, "@monti-cms/core", [initial]);
	const ddl = await readFile(new URL("./legacy-entry-storage.sql", import.meta.url), "utf8");
	await sql.raw(ddl).execute(db);
	const ids = await seedVersionCopies(db);
	await sql`update posts_data set version='사용자 버전',revision='사용자 revision',schema_epoch='사용자 schema epoch',
		layout__one__version=case when layout='one' then '하위 버전' end,
		layout__one__revision=case when layout='one' then '하위 revision' end,
		layout__one__schema_epoch=case when layout='one' then '하위 schema epoch' end`.execute(db);
	return ids;
}
export const logicalText = postsSchema(({ fields }) => {
	fields.old = { type: "select", options: ["old", "other' ; \\ value"] };
});
export const noOld = removeField("old");
export const changedFlag = postsSchema(({ fields }) => {
	fields.flag = { type: "number" };
});
export const changedPath = postsSchema(({ fields }) => {
	fields.anotherMany = fields.many;
	delete fields.many;
});
export const schemaVariants = [
	noOld,
	changedFlag,
	logicalText,
	postsSchema(({ fields }) => {
		fields.single = { type: "relation", to: "topics", many: true };
	}),
	postsSchema(({ fields }) => {
		fields.single = { type: "relation", to: "other" };
	}),
	changedPath,
	postsSchema(({ fields }) => {
		fields.layout = {
			type: "conditional",
			options: {
				one: { fields: { changedTarget: { type: "relation", to: "topics", many: true }, text: { type: "text" } } },
				two: { fields: { note: { type: "text" } } },
			},
		};
	}),
	postsSchema((posts) => {
		posts.body = false;
	}),
	postsSchema(({ fields }) => {
		fields.layout = { type: "conditional", options: { two: { fields: { note: { type: "text" } } } } };
	}),
];
export const compatibleVariants = [
	postsSchema(({ fields }) => {
		fields.added = { type: "text" };
	}),
	postsSchema(({ fields }) => {
		fields.choice = { type: "select", options: ["a", "b", "c"] };
	}),
	postsSchema(({ fields }) => {
		fields.keep = { type: "text", required: true, max: 50 };
	}),
	postsSchema(({ fields }) => {
		const layout = fields.layout;
		if (layout.type === "conditional") layout.options.three = { fields: { another: { type: "text" } } };
	}),
	postsSchema(({ fields }) => {
		fields.choice = { type: "select", options: ["a", "c"] };
	}),
];
export const displaySchema: Schema = (() => {
	const value = structuredClone(versionSchema);
	const { posts } = value.collections;
	posts.label = "글";
	posts.description = "표시 설명";
	posts.icon = "file-text";
	posts.fields.keep = { type: "text", label: "제목", description: "표시", required: false };
	posts.fields.choice = { type: "select", options: ["b", "a"] };
	posts.fields.single = { type: "relation", to: "topics" };
	posts.fields.cover = { type: "media" };
	posts.fields.layout = {
		type: "conditional",
		options: {
			two: { fields: { note: { type: "text" } } },
			one: {
				fields: { text: { type: "text", label: "표시" }, target: { type: "relation", to: "topics", many: true } },
			},
		},
	};
	posts.fields = Object.fromEntries(Object.entries(posts.fields).reverse());
	value.collections = Object.fromEntries(Object.entries(value.collections).reverse());
	return value;
})();

/** 상태별 실제 PostgreSQL 사본, 링크·미디어 사용처. 미래 스탬프도 일부 넣어 시계 역행에 영향을 받지 않게 한다. */
export async function seedVersionCopies(db: Kysely<Database>) {
	const rows = db.withTables<Record<string, Row>>();
	await sql`truncate table posts, notes, topics, other, media cascade`.execute(db);
	const target = randomUUID(),
		media = randomUUID(),
		note = randomUUID();
	await rows.insertInto("topics").values({ id: target, source_locale: "ko" }).execute();
	await rows
		.insertInto("topics_data")
		.values({ entry_id: target, locale: "ko", status: "draft", name: "관계 대상" })
		.execute();
	await rows.insertInto("notes").values({ id: note, source_locale: "ko" }).execute();
	await rows
		.insertInto("notes_data")
		.values({ entry_id: note, locale: "ko", status: "draft", name: "다른 글" })
		.execute();
	await db
		.insertInto("media")
		.values({ id: media, folder_id: null, key: randomUUID(), filename: "seed.png", mime_type: "image/png", size: 1024 })
		.execute();
	const ids = { published: randomUUID(), changed: randomUUID(), draft: randomUUID(), trashed: randomUUID() };
	const created_at = new Date("2020-01-01T00:00:00.000Z"),
		published_at = new Date("2026-01-01T00:00:00.000Z");
	const body = JSON.stringify({ blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "본문" }] }] });
	for (const [state, id] of Object.entries(ids)) {
		await rows
			.insertInto("posts")
			.values({ id, source_locale: "ko", trashed_at: state === "trashed" ? new Date() : null })
			.execute();
		for (const locale of ["ko", "en"]) {
			for (const status of state === "draft" || state === "trashed" ? ["draft"] : ["draft", "published"]) {
				const empty = state === "trashed" || state === "draft";
				const baseTime =
					state === "published" ? Date.parse("2099-01-01T00:00:00.000Z") : Date.parse("2024-01-01T00:00:00.000Z");
				const updated_at = new Date(baseTime + (state === "changed" && status === "draft" ? 3 : 0));
				await rows
					.insertInto("posts_data")
					.values({
						entry_id: id,
						locale,
						status,
						slug: `${state}-${locale}`,
						created_at,
						updated_at,
						published_at: status === "published" ? published_at : null,
						keep: "유지",
						body,
						...(empty
							? {}
							: {
									old: "old",
									flag: true,
									choice: "a",
									single: target,
									cover: media,
									layout: "one",
									layout__one__text: "유지",
								}),
					})
					.execute();
				if (!empty)
					await rows
						.insertInto("posts_rels")
						.values(
							["many", "stableMany", "layout.one.target"].map((path) => ({
								entry_id: id,
								locale,
								status,
								path,
								position: 0,
								topics_id: target,
							})),
						)
						.execute();
			}
		}
		if (state === "published" || state === "changed")
			await db
				.insertInto("media_uses")
				.values({ source_kind: "entry", source_id: id, field_path: "cover", media_id: media })
				.execute();
	}
	const fixed = await sql<{ found: boolean }>`select exists (
		select 1 from pg_attribute where attrelid = 'posts_data'::regclass and attname = '__monti_revision' and not attisdropped
	) as found`.execute(db);
	if (fixed.rows[0].found) {
		await sql`update posts_data p set __monti_published_from_revision = d.__monti_revision
			from posts_data d where p.entry_id=d.entry_id and p.locale=d.locale and p.status='published'
			and d.status='draft' and d.updated_at <= p.updated_at`.execute(db);
	}
	return { ...ids, target, media, note };
}

export async function copyRowsOf(db: Kysely<Database>, collection: string) {
	return db
		.withTables<Record<string, Row>>()
		.selectFrom(`${collection}_data`)
		.selectAll()
		.orderBy("entry_id")
		.orderBy("locale")
		.orderBy("status")
		.execute();
}
export async function relationRowsOf(db: Kysely<Database>, collection = "posts") {
	return db
		.withTables<Record<string, Row>>()
		.selectFrom(`${collection}_rels`)
		.selectAll()
		.orderBy("entry_id")
		.orderBy("locale")
		.orderBy("status")
		.orderBy("path")
		.orderBy("position")
		.execute();
}
export async function usesRowsOf(db: Kysely<Database>) {
	return db.selectFrom("media_uses").selectAll().orderBy("source_id").orderBy("field_path").execute();
}
/** 계획의 결과가 아니라 승인된 저장 의미의 실제 정의를 독립적으로 비교한다. */
export function expectedSemantic(shape: Schema, name: string) {
	const normalizedFields = (fields: Record<string, FieldSchema>): Record<string, object> =>
		Object.fromEntries(
			Object.keys(fields)
				.sort()
				.map((key) => {
					const field = fields[key];
					const common = { type: field.type, required: field.required === true };
					let meaning: object = common;
					if (field.type === "conditional")
						meaning = {
							...common,
							options: Object.fromEntries(
								Object.keys(field.options)
									.sort()
									.map((option) => [option, normalizedFields(field.options[option].fields)]),
							),
						};
					else if (field.type === "text") meaning = { ...common, max: field.max };
					else if (field.type === "select")
						meaning = { ...common, many: field.many === true, options: [...new Set(field.options)].sort() };
					else if (field.type === "media") meaning = { ...common, many: field.many === true };
					else if (field.type === "relation") meaning = { ...common, many: field.many === true, to: field.to };
					return [key, meaning];
				}),
		);
	const collection = shape.collections[name];
	return JSON.stringify({ body: collection.body === true, fields: normalizedFields(collection.fields) });
}
export async function observedVersions(client: EntryClient, rows: Row[], trashed?: string) {
	return Promise.all(
		rows
			.filter((row) => row.entry_id !== trashed)
			.map(async (row) => {
				const e = (await client.entries.get({
					id: String(row.entry_id),
					locale: String(row.locale),
					draft: row.status === "draft",
				})) as ReviewedEntry;
				return e.version;
			}),
	);
}
export interface RegistryEntry {
	epoch: string;
	semantic: string;
}
export async function registryOf(db: Kysely<Database>, name: string): Promise<RegistryEntry | null> {
	const found = await sql<{
		found: boolean;
	}>`select to_regclass(format('%I.%I', current_schema(), '__monti_collection_versions')) is not null as found`.execute(
		db,
	);
	if (!found.rows[0].found) return null;
	const { rows } =
		await sql<RegistryEntry>`select epoch::text as epoch, semantic from __monti_collection_versions where collection = ${name}`.execute(
			db,
		);
	return rows[0] ?? null;
}

const tokenPattern = /^v1:[1-9][0-9]*:[1-9][0-9]*$/;
export function rawVersions(registry: RegistryEntry | null, rows: Row[]) {
	return rows.map((row) =>
		registry === null || typeof row.__monti_revision !== "string"
			? null
			: `v1:${registry.epoch}:${row.__monti_revision}`,
	);
}
export function validDistinct(registry: RegistryEntry | null, rows: Row[]) {
	const versions = rawVersions(registry, rows);
	return (
		registry !== null &&
		versions.every((value) => value !== null && tokenPattern.test(value)) &&
		new Set(versions).size === versions.length
	);
}
export function generationAdvanced(
	before: RegistryEntry | null,
	after: RegistryEntry | null,
	beforeRows: Row[],
	afterRows: Row[],
) {
	return (
		before !== null &&
		after !== null &&
		BigInt(after.epoch) > BigInt(before.epoch) &&
		validDistinct(before, beforeRows) &&
		validDistinct(after, afterRows) &&
		rawVersions(before, beforeRows).every((version, i) => version !== rawVersions(after, afterRows)[i])
	);
}
/** 제거된 선택적 필드 재추가 같은 호환 변경은 사본 토큰을 그대로 둔다. */
export function generationPreserved(
	before: RegistryEntry | null,
	after: RegistryEntry | null,
	beforeRows: Row[],
	afterRows: Row[],
) {
	return (
		before !== null &&
		after !== null &&
		before.epoch === after.epoch &&
		validDistinct(before, beforeRows) &&
		validDistinct(after, afterRows) &&
		beforeRows.length === afterRows.length &&
		rawVersions(before, beforeRows).every((version, i) => version === rawVersions(after, afterRows)[i])
	);
}
export function copyState(rows: Row[]) {
	return rows
		.filter((row) => row.status === "draft")
		.map((draft) => {
			const published = rows.find(
				(row) => row.entry_id === draft.entry_id && row.locale === draft.locale && row.status === "published",
			);
			if (published === undefined) return "draft";
			if (Object.hasOwn(draft, "__monti_revision"))
				return draft.__monti_revision === published.__monti_published_from_revision ? "published" : "changed";
			return (draft.updated_at as Date) > (published.updated_at as Date) ? "changed" : "published";
		});
}
export function copyClocks(rows: Row[]) {
	return rows.map(({ updated_at, created_at, published_at }) => ({ updated_at, created_at, published_at }));
}
export function internalCopies(rows: Row[]) {
	return rows.map(({ __monti_revision, __monti_published_from_revision }) => ({
		__monti_revision,
		__monti_published_from_revision,
	}));
}
export function copyMetadata(rows: Row[]) {
	return rows.map(({ entry_id, locale, status, published_at, created_at }) => ({
		entry_id,
		locale,
		status,
		published_at,
		created_at,
	}));
}
export function withoutVersions(rows: Row[]) {
	return rows.map(({ __monti_revision: _revision, __monti_published_from_revision: _marker, ...rest }) => rest);
}
export function keptValues(rows: Row[], body: boolean) {
	return rows.map(({ keep, slug, body: text }) => ({ keep, slug, ...(body ? { body: text } : {}) }));
}

export async function readDraft(client: EntryClient, id: string, locale = "ko") {
	return (await client.entries.get({ id, locale, draft: true })) as ReviewedEntry;
}
export type ReviewedEntry = Entry & { version: string; published_version: string | null };
export function reviewOf(reviewed: ReviewedEntry) {
	return {
		id: reviewed.id,
		locale: reviewed.locale,
		expected_version: reviewed.version,
		expected_published_version: reviewed.published_version,
	};
}

export function reviewedOperation(
	client: EntryClient,
	action: "update" | "publish" | "unpublish",
	reviewed: ReviewedEntry,
	fields = reviewed.fields,
) {
	if (action === "update")
		return client.entries.update({
			id: reviewed.id,
			locale: reviewed.locale,
			fields,
			expected_version: reviewed.version,
		});
	return client.entries[action](reviewOf(reviewed));
}
export const reviewActions = ["update", "publish", "unpublish"] as const;
export async function rejectedReviews(db: Kysely<Database>, client: EntryClient, reviewed: ReviewedEntry) {
	const before = { copies: await copyRowsOf(db, "posts"), rels: await relationRowsOf(db), uses: await usesRowsOf(db) };
	const outcomes = [];
	for (const action of reviewActions) {
		const code = await codeOf(reviewedOperation(client, action, reviewed));
		outcomes.push({
			code,
			copies: await copyRowsOf(db, "posts"),
			rels: await relationRowsOf(db),
			uses: await usesRowsOf(db),
		});
	}
	return { before, outcomes };
}
