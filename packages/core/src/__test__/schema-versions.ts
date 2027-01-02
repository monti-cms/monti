import { randomUUID } from "node:crypto";
import { type Kysely, sql } from "kysely";
import type { Database } from "../db/types";
import type { CollectionSchema, MontiClient, Schema } from "../engine/types";
import type { entries } from "../resources/entries/entries";
import type { Entry } from "../resources/entries/types";
import { reviewedPublication } from "./publication";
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

function postsSchema(change: (posts: CollectionSchema) => void): Schema {
	const next = structuredClone(versionSchema);
	change(next.collections.posts);
	return next;
}

function removeField(field: string): Schema {
	return postsSchema(({ fields }) => {
		delete fields[field];
	});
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
	postsSchema(({ fields }) => {
		fields.added = { type: "text" };
	}),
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
		fields.choice = { type: "select", options: ["a", "c"], many: false };
	}),
	postsSchema(({ fields }) => {
		fields.keep = { type: "text", required: true };
	}),
	postsSchema(({ fields }) => {
		fields.keep = { type: "text", max: 50 };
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
export async function commentOf(
	db: Kysely<Database>,
	collection: string,
	schema?: string,
	base = false,
): Promise<string | null> {
	const { rows } = await sql<{ comment: string | null }>`
		select obj_description(c.oid, 'pg_class') as comment
		from pg_class c join pg_namespace n on n.oid=c.relnamespace
		where n.nspname = coalesce(${schema ?? null}, current_schema()) and c.relname = ${base ? collection : `${collection}_data`}
	`.execute(db);
	return rows[0]?.comment ?? null;
}

export function timesAdvance(before: Row[], after: Row[]): boolean {
	return (
		before.length === after.length &&
		before.every(
			(row, i) =>
				row.entry_id === after[i].entry_id &&
				row.locale === after[i].locale &&
				row.status === after[i].status &&
				(after[i].updated_at as Date).getTime() >= (row.updated_at as Date).getTime() + 1,
		)
	);
}

export function copyState(rows: Row[]) {
	return rows
		.filter((row) => row.status === "draft")
		.map((draft) => {
			const published = rows.find(
				(row) => row.entry_id === draft.entry_id && row.locale === draft.locale && row.status === "published",
			);
			return published === undefined
				? "draft"
				: (draft.updated_at as Date) > (published.updated_at as Date)
					? "changed"
					: "published";
		});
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
	return rows.map(({ updated_at: _updated_at, ...rest }) => rest);
}
export function keptValues(rows: Row[], body: boolean) {
	return rows.map(({ keep, slug, body: text }) => ({ keep, slug, ...(body ? { body: text } : {}) }));
}

export async function readDraft(client: EntryClient, id: string, locale = "ko") {
	return client.entries.get({ id, locale, draft: true });
}
export function reviewedOperation(
	client: EntryClient,
	action: "update" | "publish" | "unpublish",
	reviewed: Entry,
	fields = reviewed.fields,
) {
	if (action === "update")
		return client.entries.update({
			id: reviewed.id,
			locale: reviewed.locale,
			fields,
			expected_updated_at: reviewed.updated_at.toISOString(),
		});
	return client.entries[action](reviewedPublication(reviewed));
}
export const reviewActions = ["update", "publish", "unpublish"] as const;
export async function rejectedReviews(db: Kysely<Database>, client: EntryClient, reviewed: Entry) {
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
