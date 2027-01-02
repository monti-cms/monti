import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	type BlockDefinition,
	type Database,
	type Doc,
	type MontiConfig,
	MontiError,
	type MontiEvent,
	migrateMonti,
	type Schema,
	specOf,
	startMonti,
} from "@monti-cms/core";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
	codeOf,
	connectDb,
	createTestDatabase,
	gate,
	holdingAfter,
	type TestDatabase,
	testServer,
	waitForLockWaits,
} from "../__test__/database";
import { reviewedPublication } from "../__test__/publication";
import { createMemoryStorage } from "../__test__/storage";
import { revisions, revisionsOf } from "../plugin";
import type { RevisionsDatabase } from "../types";

const baseSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		authors: { fields: { name: { type: "text" } } },
		members: { fields: { name: { type: "text" } } },
		posts: {
			body: true,
			fields: {
				title: { type: "text" },
				cover: { type: "media" },
				gallery: { type: "media", many: true },
				old_gallery: { type: "media", many: true },
				author: { type: "relation", to: "authors" },
				reviewers: { type: "relation", to: "authors", many: true },
			},
		},
		notes: {
			body: false,
			fields: {
				title: { type: "text" },
				cover: { type: "media" },
			},
		},
	},
};

const paragraph = (text: string): Doc => ({
	blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text }] }],
});

const calloutBlock: BlockDefinition = { type: "callout", holds: "text" };

let testDb: TestDatabase;
let dir: string;
let schemaFile: string;
let configFile: string;

beforeEach(async () => {
	testDb = await createTestDatabase();
	dir = await mkdtemp(path.join(tmpdir(), "monti-rev-rst-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default ${JSON.stringify(baseSchema)};\n`);
	await writeFile(configFile, `export default { name: "테스트 사이트", dev: true };\n`);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true, force: true });
});

async function setup(
	options: {
		schema?: Schema;
		storage?: MontiConfig["storage"];
		blocks?: BlockDefinition[];
		db?: Kysely<Database>;
	} = {},
) {
	const db = options.db ?? testDb.db;
	const schema = options.schema ?? baseSchema;
	const plugin = revisions();
	const config: MontiConfig = {
		name: "테스트 사이트",
		dev: true,
		plugins: [plugin],
		...(options.storage !== undefined ? { storage: options.storage } : {}),
		...(options.blocks !== undefined ? { blocks: options.blocks } : {}),
	};
	await migrateMonti({ db, schema, config });
	const monti = startMonti({ db, schema, config, schemaFile, configFile });
	return { monti, config, schema };
}

async function uploadMedia(
	monti: ReturnType<typeof startMonti>,
	storage: ReturnType<typeof createMemoryStorage>,
	filename: string,
) {
	const ticket = await monti.media.startUpload({ mime_type: "image/png", size: 128 });
	storage.seed(ticket.key, { mime: "image/png", size: 128 });
	return monti.media.create({ key: ticket.key, filename });
}

function revisionsDb(db: Kysely<Database> = testDb.db) {
	return db.$extendTables<RevisionsDatabase>();
}

it("REV-RST-1 선택한 이력의 슬러그·필드·본문을 현재 글의 작업본에만 복원하고 발행본은 유지한다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "v1-slug",
		fields: { title: "v1 제목" },
		body: paragraph("v1 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		slug: "v2-slug",
		fields: { title: "v2 제목" },
		body: paragraph("v2 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		slug: "draft-slug",
		fields: { title: "작업본 제목" },
		body: paragraph("작업본 본문"),
	});
	await monti.flushEvents();
	const list = await revisionsOf(monti).list({ entry_id: created.id, locale: "ko", order: "asc" });
	const v1 = list.items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });
	const draft = await monti.entries.get({ id: created.id, locale: "ko", draft: true });
	const published = await monti.entries.get({ id: created.id, locale: "ko", draft: false });

	// REV-RST-1.1
	expect({ slug: restored.entry.slug, fields: restored.entry.fields, body: restored.entry.body }).toEqual({
		slug: "v1-slug",
		fields: { title: "v1 제목" },
		body: paragraph("v1 본문"),
	});
	// REV-RST-1.2
	expect(restored.revision).toEqual(v1);
	// REV-RST-1.3
	expect(restored.warnings).toEqual([]);
	// REV-RST-1.4
	expect({ slug: draft.slug, fields: draft.fields, body: draft.body }).toEqual({
		slug: "v1-slug",
		fields: { title: "v1 제목" },
		body: paragraph("v1 본문"),
	});
	// REV-RST-1.5
	expect({ slug: published.slug, fields: published.fields, body: published.body }).toEqual({
		slug: "v2-slug",
		fields: { title: "v2 제목" },
		body: paragraph("v2 본문"),
	});
});

it("REV-RST-2 시험 실행에서 복원하면 보정 결과와 경고를 돌려주되 작업본은 바꾸지 않고 이벤트도 통지하지 않는다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "v1-slug",
		fields: { title: "v1 제목" },
		body: paragraph("v1 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		slug: "edited-slug",
		fields: { title: "수정됨" },
		body: paragraph("수정 본문"),
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: created.id, locale: "ko" })).items[0];
	const events: MontiEvent[] = [];
	monti.onEvent((event) => {
		events.push(event);
	});

	const preview = await monti.dryRun((tx) => revisionsOf(tx).restore({ id: v1.id }));
	const draft = await monti.entries.get({ id: created.id, locale: "ko", draft: true });

	// REV-RST-2.1
	expect({ slug: preview.entry.slug, fields: preview.entry.fields, body: preview.entry.body }).toEqual({
		slug: "v1-slug",
		fields: { title: "v1 제목" },
		body: paragraph("v1 본문"),
	});
	// REV-RST-2.2
	expect({ revision: preview.revision, warnings: preview.warnings }).toEqual({ revision: v1, warnings: [] });
	// REV-RST-2.3
	expect({ slug: draft.slug, fields: draft.fields, body: draft.body }).toEqual({
		slug: "edited-slug",
		fields: { title: "수정됨" },
		body: paragraph("수정 본문"),
	});
	// REV-RST-2.4
	expect(events.filter((e) => e.operation === "revisions.restore" || e.operation === "entries.update")).toEqual([]);
});

it("REV-RST-3 현재 스키마에서 사라진 필드와 조건부 선택지·하위 필드는 제외하고 경고를 남긴다", async () => {
	const initialSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				fields: {
					title: { type: "text" },
					legacy: { type: "text" },
					banner: {
						type: "conditional",
						options: {
							promo: { fields: { label: { type: "text" } } },
							plain: { fields: { label: { type: "text" } } },
						},
					},
					hero: {
						type: "conditional",
						options: {
							quote: { fields: { text: { type: "text" }, note: { type: "text" } } },
						},
					},
				},
			},
		},
	};
	const { monti } = await setup({ schema: initialSchema });
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "drop-fields",
		fields: {
			title: "유지 제목",
			legacy: "옛 값",
			banner: { option: "promo", fields: { label: "행사" } },
			hero: { option: "quote", fields: { text: "인용문", note: "각주" } },
		},
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();
	const nextSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				fields: {
					title: { type: "text" },
					banner: {
						type: "conditional",
						options: { plain: { fields: { label: { type: "text" } } } },
					},
					hero: {
						type: "conditional",
						options: { quote: { fields: { text: { type: "text" } } } },
					},
				},
			},
		},
	};
	await monti.schema.update(nextSchema);
	await monti.entries.update({ id: created.id, locale: "ko", fields: { title: "바뀐 제목" } });
	const v1 = (await revisionsOf(monti).list({ entry_id: created.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-3.1
	expect(restored.entry.fields).toEqual({
		title: "유지 제목",
		hero: { option: "quote", fields: { text: "인용문" } },
	});
	// REV-RST-3.2
	expect(restored.warnings).toEqual(
		expect.arrayContaining([
			{ kind: "dropped_field", path: "legacy" },
			{ kind: "dropped_field", path: "banner.promo" },
			{ kind: "dropped_field", path: "hero.quote.note" },
		]),
	);
});

it("REV-RST-4 현재 스키마의 타입이나 제약에 맞지 않는 필드 값은 비우고 경고를 남긴다", async () => {
	const initialSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				fields: {
					title: { type: "text" },
					summary: { type: "text", max: 50 },
					category: { type: "select", options: ["news", "tech"] },
					code: { type: "text" },
					tags: { type: "select", options: ["a", "b"] },
				},
			},
		},
	};
	const { monti } = await setup({ schema: initialSchema });
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "incompat",
		fields: {
			title: "원래 제목",
			summary: "열 글자를 훌쩍 넘는 아주 긴 요약문",
			category: "tech",
			code: "abc",
			tags: "a",
		},
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();
	const nextSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				fields: {
					title: { type: "text" },
					summary: { type: "text", max: 5 },
					category: { type: "select", options: ["news"] },
					code: { type: "number" },
					tags: { type: "select", options: ["a", "b"], many: true },
					extra: { type: "text" },
				},
			},
		},
	};
	await monti.schema.update(nextSchema);
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		fields: { title: "임시", summary: "짧음", category: "news", code: 10, tags: ["b"], extra: "새 값" },
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: created.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-4.1
	expect(restored.entry.fields).toEqual({ title: "원래 제목" });
	// REV-RST-4.2
	expect(restored.warnings).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "incompatible_field", path: "summary", reason: expect.any(String) }),
			expect.objectContaining({ kind: "incompatible_field", path: "category", reason: expect.any(String) }),
			expect.objectContaining({ kind: "incompatible_field", path: "code", reason: expect.any(String) }),
			expect.objectContaining({ kind: "incompatible_field", path: "tags", reason: expect.any(String) }),
		]),
	);
});

it("REV-RST-5 휴지통에 있거나 삭제된 미디어·관계 참조 필드는 제외하고 경고를 남긴다", async () => {
	const storage = createMemoryStorage();
	const { monti } = await setup({ storage });
	const keepMedia = await uploadMedia(monti, storage, "keep.png");
	const trashMedia = await uploadMedia(monti, storage, "trash.png");
	const keepAuthor = await monti.entries.create({
		collection: "authors",
		locale: "ko",
		slug: "keep-author",
		fields: { name: "유지 저자" },
	});
	const delAuthor = await monti.entries.create({
		collection: "authors",
		locale: "ko",
		slug: "del-author",
		fields: { name: "삭제 저자" },
	});
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "refs-post",
		fields: {
			title: "참조 글",
			cover: trashMedia.id,
			gallery: [keepMedia.id, trashMedia.id],
			old_gallery: [trashMedia.id],
			author: delAuthor.id,
			reviewers: [keepAuthor.id, delAuthor.id],
		},
		body: paragraph("본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.trash.move({ id: trashMedia.id });
	await monti.trash.move({ id: delAuthor.id });
	await monti.trash.delete({ id: delAuthor.id });
	await monti.entries.update({ id: post.id, locale: "ko", fields: { title: "수정됨" } });
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-5.1
	expect(restored.entry.fields).toEqual({
		title: "참조 글",
		gallery: [keepMedia.id],
		reviewers: [keepAuthor.id],
	});
	// REV-RST-5.2
	expect(restored.warnings).toEqual(
		expect.arrayContaining([
			{ kind: "dropped_reference", path: "cover", refId: trashMedia.id },
			{ kind: "dropped_reference", path: "gallery", refId: trashMedia.id },
			{ kind: "dropped_reference", path: "old_gallery", refId: trashMedia.id },
			{ kind: "dropped_reference", path: "author", refId: delAuthor.id },
			{ kind: "dropped_reference", path: "reviewers", refId: delAuthor.id },
		]),
	);
});

it("REV-RST-6 관계 필드의 대상 컬렉션이 바뀌었으면 이전 컬렉션을 가리키던 참조를 제외하고 경고를 남긴다", async () => {
	const { monti } = await setup();
	const author = await monti.entries.create({
		collection: "authors",
		locale: "ko",
		slug: "old-author",
		fields: { name: "옛 저자" },
	});
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "target-changed",
		fields: { title: "대상 변경", author: author.id },
		body: paragraph("본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	const nextSchema: Schema = {
		...baseSchema,
		collections: {
			...baseSchema.collections,
			posts: {
				...baseSchema.collections.posts,
				fields: {
					...baseSchema.collections.posts.fields,
					author: { type: "relation", to: "members" },
				},
			},
		},
	};
	await monti.schema.update(nextSchema);
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-6.1
	expect("author" in restored.entry.fields).toBe(false);
	// REV-RST-6.2
	expect(restored.warnings).toEqual([{ kind: "dropped_reference", path: "author", refId: author.id }]);
});

it("REV-RST-7 본문 안에 휴지통이나 삭제된 미디어 참조가 있으면 블록은 유지한 채 해당 미디어 ID만 제거하고 경고를 남긴다", async () => {
	const storage = createMemoryStorage();
	const galleryBlock: BlockDefinition = { type: "gallery", holds: "nothing" };
	const { monti } = await setup({ storage, blocks: [galleryBlock] });
	const keepImage = await uploadMedia(monti, storage, "keep-image.png");
	const keepGallery = await uploadMedia(monti, storage, "keep-gallery.png");
	const trashMedia = await uploadMedia(monti, storage, "trash.png");
	const originalBody: Doc = {
		blocks: [
			{ id: "img1", type: "image", attrs: { mediaId: trashMedia.id, alt: "예전 사진" } },
			{ id: "img2", type: "image", attrs: { mediaId: keepImage.id, alt: "유지 사진" } },
			{ id: "gal1", type: "gallery", attrs: { mediaIds: [keepGallery.id, trashMedia.id] } },
		],
	};
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "body-media",
		fields: { title: "본문 미디어" },
		body: originalBody,
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.trash.move({ id: trashMedia.id });
	await monti.entries.update({
		id: post.id,
		locale: "ko",
		fields: { title: "수정됨" },
		body: paragraph("다른 본문"),
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-7.1
	expect(restored.entry.body).toEqual({
		blocks: [
			{ id: "img1", type: "image", attrs: { alt: "예전 사진" } },
			{ id: "img2", type: "image", attrs: { mediaId: keepImage.id, alt: "유지 사진" } },
			{ id: "gal1", type: "gallery", attrs: { mediaIds: [keepGallery.id] } },
		],
	});
	// REV-RST-7.2
	expect(restored.warnings).toEqual([
		{ kind: "dropped_reference", path: "body", refId: trashMedia.id },
		{ kind: "dropped_reference", path: "body", refId: trashMedia.id },
	]);
});

it("REV-RST-8 저장소가 설정되지 않은 사이트에서도 미디어 참조가 있는 이력을 복원할 수 있다", async () => {
	const storage = createMemoryStorage();
	const { monti: withStorage } = await setup({ storage });
	const media = await uploadMedia(withStorage, storage, "cover.png");
	const note = await withStorage.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "no-storage",
		fields: { title: "초기 제목", cover: media.id },
	});
	await withStorage.entries.publish(await reviewedPublication(withStorage, note.id, "ko"));
	await withStorage.flushEvents();
	await withStorage.entries.update({ id: note.id, locale: "ko", fields: { title: "바뀐 제목" } });
	const v1 = (await revisionsOf(withStorage).list({ entry_id: note.id, locale: "ko" })).items[0];

	const withoutStorage = startMonti({
		db: testDb.db,
		schema: baseSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [revisions()] },
		schemaFile,
		configFile,
	});
	const restored = await revisionsOf(withoutStorage).restore({ id: v1.id });

	// REV-RST-8.1
	expect(restored.entry.fields).toEqual({ title: "초기 제목", cover: media.id });
	// REV-RST-8.2
	expect(restored.warnings).toEqual([]);
});

it("REV-RST-9 컬렉션에서 본문이 꺼졌으면 이력의 본문을 버리고 경고를 남긴다", async () => {
	const { monti } = await setup();
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "drop-body",
		fields: { title: "원래 제목" },
		body: paragraph("원래 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.schema.update({
		...baseSchema,
		collections: {
			...baseSchema.collections,
			posts: { ...baseSchema.collections.posts, body: false },
		},
	});
	await monti.entries.update({ id: post.id, locale: "ko", fields: { title: "바뀐 제목" } });
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-9.1
	expect({ fields: restored.entry.fields, hasBody: "body" in restored.entry }).toEqual({
		fields: { title: "원래 제목" },
		hasBody: false,
	});
	// REV-RST-9.2
	expect(restored.warnings).toEqual([{ kind: "dropped_body" }]);
});

it("REV-RST-10 이력의 본문이 현재 블록·마크 규칙에 맞지 않으면 현재 작업본의 본문을 유지하고 경고를 남긴다", async () => {
	const { monti: withCallout } = await setup({ blocks: [calloutBlock] });
	const post = await withCallout.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "callout-post",
		fields: { title: "원래 제목" },
		body: { blocks: [{ id: "c1", type: "callout", content: [{ type: "text", text: "안내" }] }] },
	});
	await withCallout.entries.publish(await reviewedPublication(withCallout, post.id, "ko"));
	await withCallout.flushEvents();
	const v1 = (await revisionsOf(withCallout).list({ entry_id: post.id, locale: "ko" })).items[0];

	const withoutCallout = startMonti({
		db: testDb.db,
		schema: baseSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [revisions()] },
		schemaFile,
		configFile,
	});
	await withoutCallout.entries.update({
		id: post.id,
		locale: "ko",
		fields: { title: "바뀐 제목" },
		body: paragraph("현재 유효한 본문"),
	});

	const restored = await revisionsOf(withoutCallout).restore({ id: v1.id });

	// REV-RST-10.1
	expect({ fields: restored.entry.fields, body: restored.entry.body }).toEqual({
		fields: { title: "원래 제목" },
		body: paragraph("현재 유효한 본문"),
	});
	// REV-RST-10.2
	expect(restored.warnings).toEqual([
		expect.objectContaining({ kind: "incompatible_body", issues: expect.arrayContaining([expect.any(Object)]) }),
	]);
});

it("REV-RST-11 본문이 없던 이력을 본문이 있는 현재 작업본에 복원하면 현재 작업본 본문을 유지하고 경고를 남긴다", async () => {
	const { monti } = await setup();
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "body-unchanged",
		fields: { title: "원래 제목" },
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({
		id: post.id,
		locale: "ko",
		fields: { title: "바뀐 제목" },
		body: paragraph("나중에 쓴 본문"),
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-11.1
	expect({ fields: restored.entry.fields, body: restored.entry.body }).toEqual({
		fields: { title: "원래 제목" },
		body: paragraph("나중에 쓴 본문"),
	});
	// REV-RST-11.2
	expect(restored.warnings).toEqual([{ kind: "body_unchanged" }]);
});

it("REV-RST-12 이력의 슬러그를 다른 활성 글이 이미 쓰고 있으면 현재 작업본 슬러그를 유지하고 경고를 남긴다", async () => {
	const { monti } = await setup();
	const target = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "shared-slug",
		fields: { title: "원래 제목" },
		body: paragraph("원래 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, target.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({
		id: target.id,
		locale: "ko",
		slug: "moved-slug",
		fields: { title: "수정 제목" },
		body: paragraph("수정 본문"),
	});
	await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "shared-slug",
		fields: { title: "다른 글" },
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: target.id, locale: "ko" })).items[0];

	const restored = await revisionsOf(monti).restore({ id: v1.id });

	// REV-RST-12.1
	expect({ slug: restored.entry.slug, fields: restored.entry.fields, body: restored.entry.body }).toEqual({
		slug: "moved-slug",
		fields: { title: "원래 제목" },
		body: paragraph("원래 본문"),
	});
	// REV-RST-12.2
	expect(restored.warnings).toEqual([{ kind: "slug_conflict", requested: "shared-slug", kept: "moved-slug" }]);
});

it("REV-RST-13 유지하려는 현재 작업본 본문 자체가 현재 규칙에 어긋나면 복원을 거절하고 작업본을 바꾸지 않는다", async () => {
	const { monti: withCallout } = await setup({ blocks: [calloutBlock] });
	const post = await withCallout.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "both-invalid",
		fields: { title: "원래 제목" },
		body: { blocks: [{ id: "c1", type: "callout", content: [{ type: "text", text: "안내" }] }] },
	});
	await withCallout.entries.publish(await reviewedPublication(withCallout, post.id, "ko"));
	await withCallout.flushEvents();
	await withCallout.entries.update({ id: post.id, locale: "ko", slug: "kept-slug", fields: { title: "바뀐 제목" } });
	const v1 = (await revisionsOf(withCallout).list({ entry_id: post.id, locale: "ko" })).items[0];

	const withoutCallout = startMonti({
		db: testDb.db,
		schema: baseSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [revisions()] },
		schemaFile,
		configFile,
	});
	const code = await codeOf(revisionsOf(withoutCallout).restore({ id: v1.id }));
	const draft = await withoutCallout.entries.get({ id: post.id, locale: "ko", draft: true });

	// REV-RST-13.1
	expect(code).toBe("BAD_REQUEST");
	// REV-RST-13.2
	expect({ slug: draft.slug, fields: draft.fields, body: draft.body }).toEqual({
		slug: "kept-slug",
		fields: { title: "바뀐 제목" },
		body: { blocks: [{ id: "c1", type: "callout", content: [{ type: "text", text: "안내" }] }] },
	});
});

it("REV-RST-14 작업본이 그사이 수정되어 기대한 작업본 버전과 다르면 복원을 거절한다", async () => {
	const { monti } = await setup();
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "stale-v1",
		fields: { title: "v1" },
		body: paragraph("v1 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({
		id: post.id,
		locale: "ko",
		slug: "stale-current",
		fields: { title: "현재" },
		body: paragraph("현재 본문"),
	});
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const code = await codeOf(revisionsOf(monti).restore({ id: v1.id, expected_version: post.version }));
	const draft = await monti.entries.get({ id: post.id, locale: "ko", draft: true });

	// REV-RST-14.1
	expect(code).toBe("CONFLICT");
	// REV-RST-14.2
	expect({ slug: draft.slug, fields: draft.fields, body: draft.body }).toEqual({
		slug: "stale-current",
		fields: { title: "현재" },
		body: paragraph("현재 본문"),
	});
});

it("REV-RST-15 같은 작업본 버전을 기대하며 복원을 동시에 두 번 실행하면 하나만 성공하고 나머지는 충돌로 거절된다", async () => {
	const db1 = connectDb(testServer(testDb.name));
	const db2 = connectDb(testServer(testDb.name));
	try {
		const plugin1 = revisions();
		const plugin2 = revisions();
		const config1: MontiConfig = { name: "테스트 사이트", dev: true, plugins: [plugin1] };
		const config2: MontiConfig = { name: "테스트 사이트", dev: true, plugins: [plugin2] };
		await migrateMonti({ db: testDb.db, schema: baseSchema, config: config1 });
		const setupMonti = startMonti({ db: testDb.db, schema: baseSchema, config: config1, schemaFile, configFile });
		const post = await setupMonti.entries.create({
			collection: "posts",
			locale: "ko",
			slug: "race-v1",
			fields: { title: "v1" },
		});
		await setupMonti.entries.publish(await reviewedPublication(setupMonti, post.id, "ko"));
		await setupMonti.entries.update({ id: post.id, locale: "ko", slug: "race-v2", fields: { title: "v2" } });
		await setupMonti.entries.publish(await reviewedPublication(setupMonti, post.id, "ko"));
		const current = await setupMonti.entries.get({ id: post.id, locale: "ko", draft: true });
		await setupMonti.flushEvents();
		const list = await revisionsOf(setupMonti).list({ entry_id: post.id, locale: "ko", order: "asc" });
		const expected = current.version;

		const held = gate();
		const pausedDb1 = holdingAfter(db1, /for no key update/i, held.pass);
		const monti1 = startMonti({ db: pausedDb1, schema: baseSchema, config: config1, schemaFile, configFile });
		const monti2 = startMonti({ db: db2, schema: baseSchema, config: config2, schemaFile, configFile });

		const first = revisionsOf(monti1).restore({ id: list.items[0].id, expected_version: expected });
		let second: Promise<unknown> | undefined;
		try {
			const reached = await Promise.race([
				held.reached.then(() => true),
				first.then(
					() => false,
					() => false,
				),
			]);
			if (reached) {
				second = revisionsOf(monti2).restore({ id: list.items[1].id, expected_version: expected });
				await waitForLockWaits(testDb.db, 1);
			}
			held.open();
		} finally {
			held.open();
		}
		const secondRun = second ?? Promise.reject(new Error("NOT_STARTED"));
		const outcomes = await Promise.all([
			first.then(
				() => "OK",
				(error: unknown) => (error instanceof MontiError ? error.code : "OTHER"),
			),
			secondRun.then(
				() => "OK",
				(error: unknown) => (error instanceof MontiError ? error.code : "OTHER"),
			),
		]);

		// REV-RST-15.1
		expect(outcomes.sort()).toEqual(["CONFLICT", "OK"]);
	} finally {
		await db1.destroy();
		await db2.destroy();
	}
});

it("REV-RST-16 존재하지 않는 이력 ID는 복원할 수 없다", async () => {
	const { monti } = await setup();

	const code = await codeOf(revisionsOf(monti).restore({ id: randomUUID() }));

	// REV-RST-16.1
	expect(code).toBe("NOT_FOUND");
});

it("REV-RST-17 휴지통에 있는 글의 이력은 복원할 수 없다", async () => {
	const { monti } = await setup();
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "trashed-post",
		fields: { title: "휴지통" },
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.trash.move({ id: post.id });
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];

	const code = await codeOf(revisionsOf(monti).restore({ id: v1.id }));

	// REV-RST-17.1
	expect(code).toBe("NOT_FOUND");
});

it("REV-RST-18 원글·언어·컬렉션이 이미 사라진 고아 이력은 복원할 수 없다", async () => {
	const { monti } = await setup();
	const existing = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "only-ko",
		fields: { title: "한국어만" },
	});
	const deletedEntryRevId = randomUUID();
	const deletedLocaleRevId = randomUUID();
	const deletedColRevId = randomUUID();
	await revisionsDb()
		.insertInto("revisions.revisions")
		.values([
			{
				id: deletedEntryRevId,
				entry_id: randomUUID(),
				collection: "posts",
				locale: "ko",
				version: 1,
				slug: "gone-entry",
				fields: JSON.stringify({}),
				body: null,
				published_at: new Date(),
			},
			{
				id: deletedLocaleRevId,
				entry_id: existing.id,
				collection: "posts",
				locale: "en",
				version: 1,
				slug: "gone-locale",
				fields: JSON.stringify({}),
				body: null,
				published_at: new Date(),
			},
			{
				id: deletedColRevId,
				entry_id: randomUUID(),
				collection: "retired",
				locale: "ko",
				version: 1,
				slug: "gone-col",
				fields: JSON.stringify({}),
				body: null,
				published_at: new Date(),
			},
		])
		.execute();

	const codes = await Promise.all([
		codeOf(revisionsOf(monti).restore({ id: deletedEntryRevId })),
		codeOf(revisionsOf(monti).restore({ id: deletedLocaleRevId })),
		codeOf(revisionsOf(monti).restore({ id: deletedColRevId })),
	]);

	// REV-RST-18.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"]);
});

it("REV-RST-19 잘못된 이력 ID·버전 형식이나 이전 비교 키로는 복원할 수 없다", async () => {
	const { monti } = await setup();
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "invalid-restore",
		fields: { title: "발행한 제목" },
		body: paragraph("발행한 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({ id: post.id, locale: "ko", fields: { title: "바뀐 초안" } });
	const v1 = (await revisionsOf(monti).list({ entry_id: post.id, locale: "ko" })).items[0];
	const current = await monti.entries.get({ id: post.id, locale: "ko", draft: true });
	const legacy = current.updated_at.toISOString();
	const inputs = [
		{ id: "not-a-uuid" },
		{ id: v1.id, expected_version: "not-a-version" },
		{ id: v1.id, expected_updated_at: legacy },
		{ id: v1.id, expected_updated_at: legacy, expected_version: "v1:1:1" },
	];
	const copies = () =>
		testDb.db
			.withTables<Record<string, Record<string, unknown>>>()
			.selectFrom("posts_data")
			.selectAll()
			.where("entry_id", "=", post.id)
			.orderBy("locale")
			.orderBy("status")
			.execute();
	const observations = [];
	for (const input of inputs) {
		const before = await copies();
		const code = await codeOf(revisionsOf(monti).restore(input));
		observations.push({ before, code, after: await copies() });
	}

	// REV-RST-19.1
	expect(observations.map(({ code }) => code)).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// REV-RST-19.2
	expect(observations.map(({ after }) => after)).toEqual(observations.map(({ before }) => before));
});

it("REV-RST-20 복원 작업이 명세에 쓰기 작업과 입력 JSON Schema로 노출된다", async () => {
	const { monti } = await setup();
	const fromSpecOf = specOf([revisions()]).find((entry) => entry.name === "revisions.restore");
	const fromMonti = monti.spec().find((entry) => entry.name === "revisions.restore");

	// REV-RST-20.1
	expect({ specOf: fromSpecOf?.kind, monti: fromMonti?.kind }).toEqual({ specOf: "write", monti: "write" });
	// REV-RST-20.2
	expect({
		specOf: fromSpecOf !== undefined && !("sensitive" in fromSpecOf),
		monti: fromMonti !== undefined && !("sensitive" in fromMonti),
	}).toEqual({ specOf: true, monti: true });
	// REV-RST-20.3
	expect({ specOf: fromSpecOf?.input.type, monti: fromMonti?.input.type }).toEqual({
		specOf: "object",
		monti: "object",
	});
});
