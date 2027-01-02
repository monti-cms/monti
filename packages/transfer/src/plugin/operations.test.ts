import { randomUUID } from "node:crypto";
import { type Doc, type Entry, type MontiEvent, type Schema, specOf } from "@monti-cms/core";
import { sql } from "kysely";
import { afterEach, expect, it, vi } from "vitest";
import { createTestSite, errorCodeOf, publishFixture, type TestSite, uploadAndCreateMedia } from "../__test__/env";
import { dataOf } from "../files/run";
import type { TransferBundle } from "../types";
import { transfer } from "./plugin";

const sites: TestSite[] = [];

async function openSite(options: Parameters<typeof createTestSite>[0]): Promise<TestSite> {
	const site = await createTestSite(options);
	sites.push(site);
	return site;
}

afterEach(async () => {
	while (sites.length > 0) {
		const site = sites.pop();
		if (site !== undefined) await site.drop();
	}
});

const blogSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		authors: {
			body: false,
			fields: { name: { type: "text", required: true } },
		},
		posts: {
			body: true,
			fields: {
				title: { type: "text", required: true },
				cover: { type: "media" },
				author: { type: "relation", to: "authors" },
				related: { type: "relation", to: "posts" },
				links: { type: "relation", to: "posts", many: true },
				kind: {
					type: "conditional",
					options: {
						article: { fields: { summary: { type: "text" }, pick: { type: "relation", to: "posts" } } },
						gallery: { fields: { photo: { type: "media" } } },
					},
				},
			},
		},
	},
};

function paragraphDoc(text: string, id = "p1"): Doc {
	return { blocks: [{ id, type: "paragraph", content: [{ type: "text", text }] }] };
}

it("TRF-OP-1 `data.export`가 활성 폴더, 미디어 메타데이터, 템플릿, 다국어 글의 초안·발행본·변경본을 JSON 번들로 반환한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, name: "My CMS" });
	const mediaRoot = await monti.folders.create({ scope: "media", name: "Assets" });
	const postsRoot = await monti.folders.create({ scope: "posts", name: "News" });
	const postsChild = await monti.folders.create({ scope: "posts", name: "2026", parent_id: postsRoot.id });
	const media = await uploadAndCreateMedia(monti, {
		filename: "hero.png",
		mime_type: "image/png",
		bytes: new Uint8Array([1, 2, 3]),
		folder_id: mediaRoot.id,
		width: 640,
		height: 480,
	});
	const tpl = await monti.templates.create({ collection: "posts", name: "기본", content: paragraphDoc("템플릿 본문") });
	const draftEntry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "draft-one",
		folder_id: postsChild.id,
		fields: { title: "초안 제목" },
	});
	const pubEntry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "pub-one",
		fields: { title: "발행 제목" },
		body: paragraphDoc("발행 본문"),
	});
	await publishFixture(monti, { id: pubEntry.id, locale: "ko", published_at: "2026-12-01T00:00:00.000Z" });
	const changedEntry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "changed-ko",
		fields: { title: "원래 발행" },
		body: paragraphDoc("발행 원문"),
	});
	await publishFixture(monti, { id: changedEntry.id, locale: "ko", published_at: "2026-12-02T00:00:00.000Z" });
	await monti.entries.update({
		id: changedEntry.id,
		locale: "ko",
		fields: { title: "수정된 초안" },
		body: paragraphDoc("수정된 원문"),
	});
	await monti.entries.addLocale({
		id: changedEntry.id,
		locale: "en",
		slug: "changed-en",
		fields: { title: "English Live" },
		body: paragraphDoc("English body"),
	});
	await publishFixture(monti, { id: changedEntry.id, locale: "en", published_at: "2026-12-03T00:00:00.000Z" });

	const bundle = await dataOf(monti).export();
	const byId = new Map(bundle.entries.map((entry) => [entry.id, entry]));

	// TRF-OP-1.1
	expect({
		version: bundle.version,
		site: bundle.site,
		folders: bundle.folders.length,
		media: bundle.media.map((m) => ({ id: m.id, hasUrl: typeof m.url === "string" && m.url.startsWith("http") })),
		templates: bundle.templates.length,
		entries: bundle.entries.length,
	}).toEqual({
		version: 1,
		site: { name: "My CMS" },
		folders: 3,
		media: [{ id: media.id, hasUrl: true }],
		templates: 1,
		entries: 3,
	});
	// TRF-OP-1.2
	expect({
		draft: byId.get(draftEntry.id)?.locales.ko,
		published: byId.get(pubEntry.id)?.locales.ko,
	}).toEqual({
		draft: { draft: { slug: "draft-one", fields: { title: "초안 제목" }, body: draftEntry.body } },
		published: {
			draft: { slug: "pub-one", fields: { title: "발행 제목" }, body: paragraphDoc("발행 본문") },
			published: { published_at: "2026-12-01T00:00:00.000Z" },
		},
	});
	// TRF-OP-1.3
	expect(byId.get(changedEntry.id)?.locales.ko).toEqual({
		draft: { slug: "changed-ko", fields: { title: "수정된 초안" }, body: paragraphDoc("수정된 원문") },
		published: {
			published_at: "2026-12-02T00:00:00.000Z",
			copy: { slug: "changed-ko", fields: { title: "원래 발행" }, body: paragraphDoc("발행 원문") },
		},
	});
	// TRF-OP-1.4
	expect({
		en: byId.get(changedEntry.id)?.locales.en,
		childParent: bundle.folders.find((f) => f.id === postsChild.id)?.parent_id,
		tplContent: bundle.templates.find((t) => t.id === tpl.id)?.content,
	}).toEqual({
		en: {
			draft: { slug: "changed-en", fields: { title: "English Live" }, body: paragraphDoc("English body") },
			published: { published_at: "2026-12-03T00:00:00.000Z" },
		},
		childParent: postsRoot.id,
		tplContent: paragraphDoc("템플릿 본문"),
	});
});

it("TRF-OP-2 `data.export`는 활성 글이 한 페이지 상한인 200건을 넘어도 끝까지 빠짐없이 반환한다", async () => {
	const simple: Schema = { locales: ["ko"], collections: { items: { fields: { n: { type: "number" } } } } };
	const { monti } = await openSite({ schema: simple, withStorage: false });
	await monti.transaction(async (tx) => {
		for (let i = 0; i < 205; i += 1) {
			await tx.entries.create({ collection: "items", locale: "ko", fields: { n: i } });
		}
	});

	const bundle = await dataOf(monti).export();

	// TRF-OP-2.1
	expect({ count: bundle.entries.length, unique: new Set(bundle.entries.map((e) => e.id)).size }).toEqual({
		count: 205,
		unique: 205,
	});
});

it("TRF-OP-3 `data.export`는 활성 미디어가 한 페이지 상한인 200건을 넘어도 끝까지 빠짐없이 반환한다", async () => {
	const simple: Schema = { locales: ["ko"], collections: { items: { fields: {} } } };
	const { monti, storageServer } = await openSite({ schema: simple });
	const bytes = new Uint8Array([42]);
	for (let i = 0; i < 205; i += 1) {
		const ticket = await monti.media.startUpload({ mime_type: "application/octet-stream", size: 1 });
		storageServer?.objects.set(ticket.key, { bytes, mime: "application/octet-stream" });
		await monti.media.create({ key: ticket.key, filename: `f-${i}.bin` });
	}

	const bundle = await dataOf(monti).export();

	// TRF-OP-3.1
	expect({ count: bundle.media.length, unique: new Set(bundle.media.map((m) => m.id)).size }).toEqual({
		count: 205,
		unique: 205,
	});
});

it("TRF-OP-4 `data.export`에 `collections`를 지정하면 해당 컬렉션의 스키마·폴더·템플릿·글만 추려 반환한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	await monti.folders.create({ scope: "posts", name: "P" });
	await monti.folders.create({ scope: "authors", name: "A" });
	await monti.templates.create({ collection: "posts", name: "PT", content: paragraphDoc("p") });
	await monti.templates.create({ collection: "authors", name: "AT", content: paragraphDoc("a") });
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "P1" } });
	await monti.entries.create({ collection: "authors", locale: "ko", fields: { name: "A1" } });

	const bundle = await dataOf(monti).export({ collections: ["posts"] });

	// TRF-OP-4.1
	expect(Object.keys(bundle.schema?.collections ?? {})).toEqual(["posts"]);
	// TRF-OP-4.2
	expect({
		folders: bundle.folders.map((f) => f.scope),
		templates: bundle.templates.map((t) => t.collection),
		entries: bundle.entries.map((e) => e.collection),
	}).toEqual({
		folders: ["posts"],
		templates: ["posts"],
		entries: ["posts"],
	});
});

it("TRF-OP-5 `data.export`에 `includeMedia: false`를 주면 미디어 목록과 미디어 폴더를 생략한다", async () => {
	const { monti } = await openSite({ schema: blogSchema });
	const folder = await monti.folders.create({ scope: "media", name: "M" });
	await uploadAndCreateMedia(monti, {
		filename: "a.png",
		mime_type: "image/png",
		bytes: new Uint8Array([1]),
		folder_id: folder.id,
	});
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "Hello" } });

	const bundle = await dataOf(monti).export({ includeMedia: false });

	// TRF-OP-5.1
	expect({ media: bundle.media, mediaFolders: bundle.folders.filter((f) => f.scope === "media") }).toEqual({
		media: [],
		mediaFolders: [],
	});
});

it("TRF-OP-6 `data.export`는 휴지통 항목과 관리자·세션·API 키·설정 비밀값을 반환하지 않는다", async () => {
	const secret = "0123456789abcdef0123456789abcdef";
	const { monti, db } = await openSite({
		schema: blogSchema,
		secret,
		extraPlugins: [{ name: "mail-keys", keyServices: [{ service: "mail", check: async () => {} }] }],
	});
	await monti.admin.create({ email: "owner@example.com", password: "super-secret-password-123" });
	const sess = await monti.session.create({ email: "owner@example.com", password: "super-secret-password-123" });
	const apiKey = await monti.keys.create({ service: "mail", name: "mail-primary", secret: "sk-live-secret-9999" });
	const adminRow = await db.selectFrom("admin").select(["password_hash"]).executeTakeFirstOrThrow();
	const keyRow = await db
		.selectFrom("api_keys")
		.select(["secret"])
		.where("id", "=", apiKey.id)
		.executeTakeFirstOrThrow();
	const active = await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "Keep" } });
	const trashedEntry = await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "Trash" } });
	const trashedFolder = await monti.folders.create({ scope: "posts", name: "TrashDir" });
	const trashedMedia = await uploadAndCreateMedia(monti, {
		filename: "gone.png",
		mime_type: "image/png",
		bytes: new Uint8Array([9]),
	});
	await monti.trash.move({ id: trashedEntry.id });
	await monti.trash.move({ id: trashedFolder.id });
	await monti.trash.move({ id: trashedMedia.id });

	const bundle = await dataOf(monti).export();
	const serialized = JSON.stringify(bundle);

	// TRF-OP-6.1
	expect({
		entries: bundle.entries.map((e) => e.id),
		folders: bundle.folders.map((f) => f.id),
		media: bundle.media.map((m) => m.id),
	}).toEqual({
		entries: [active.id],
		folders: [],
		media: [],
	});
	// TRF-OP-6.2
	expect(
		[
			"owner@example.com",
			"super-secret-password-123",
			adminRow.password_hash,
			sess.token,
			apiKey.id,
			"mail-primary",
			"sk-live-secret-9999",
			keyRow.secret,
			secret,
			"storage",
			"plugins",
		].some((needle) => serialized.includes(needle)),
	).toBe(false);
});

it("TRF-OP-7 스토리지가 설정되지 않은 사이트에서도 `data.export`는 미디어 없이 정상 반환한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "Solo" } });

	const bundle = await dataOf(monti).export();

	// TRF-OP-7.1
	expect({ media: bundle.media.length, entries: bundle.entries.length }).toEqual({ media: 0, entries: 1 });
});

it("TRF-OP-8 `data.export`에 빈 `collections`나 중복·없는 컬렉션 이름을 넘기면 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });

	const codes = [
		await errorCodeOf(dataOf(monti).export({ collections: [] })),
		await errorCodeOf(dataOf(monti).export({ collections: ["posts", "posts"] })),
		await errorCodeOf(dataOf(monti).export({ collections: ["missing"] })),
	];

	// TRF-OP-8.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("TRF-IMP-1 `data.import`가 폴더, `mediaKeys`로 올린 미디어, 템플릿, 다국어·발행 상태 글을 새 ID로 매핑해 복원한다", async () => {
	const src = await openSite({ schema: blogSchema });
	const dst = await openSite({ schema: blogSchema });
	const mediaDir = await src.monti.folders.create({ scope: "media", name: "Images" });
	const postDir = await src.monti.folders.create({ scope: "posts", name: "Blog" });
	const subDir = await src.monti.folders.create({ scope: "posts", name: "Tech", parent_id: postDir.id });
	const mediaBytes = new Uint8Array([137, 80, 78, 71]);
	const media = await uploadAndCreateMedia(src.monti, {
		filename: "cover.png",
		mime_type: "image/png",
		bytes: mediaBytes,
		folder_id: mediaDir.id,
		width: 800,
		height: 600,
	});
	const tplDoc: Doc = { blocks: [{ id: "img1", type: "image", attrs: { mediaId: media.id } }] };
	await src.monti.templates.create({ collection: "posts", name: "기본", content: tplDoc });
	const entry = await src.monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "roundtrip-ko",
		folder_id: subDir.id,
		fields: { title: "발행 제목", cover: media.id, kind: { option: "gallery", fields: { photo: media.id } } },
		body: tplDoc,
	});
	await publishFixture(src.monti, { id: entry.id, locale: "ko", published_at: "2026-12-05T00:00:00.000Z" });
	await src.monti.entries.update({
		id: entry.id,
		locale: "ko",
		fields: { title: "수정 초안", cover: media.id, kind: { option: "gallery", fields: { photo: media.id } } },
	});
	await src.monti.entries.addLocale({
		id: entry.id,
		locale: "en",
		slug: "roundtrip-en",
		fields: { title: "English Live", cover: media.id },
	});
	await publishFixture(src.monti, { id: entry.id, locale: "en", published_at: "2026-12-06T00:00:00.000Z" });

	const bundle = await dataOf(src.monti).export();
	const ticket = await dst.monti.media.startUpload({ mime_type: "image/png", size: mediaBytes.byteLength });
	await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: Uint8Array.from(mediaBytes).buffer });
	const events: MontiEvent[] = [];
	dst.monti.onEvent((event) => {
		events.push(event);
	});
	const result = await dataOf(dst.monti).import({ bundle, mediaKeys: { [media.id]: ticket.key } });
	await dst.monti.flushEvents();

	const newMediaId = result.idMap.media[media.id];
	const newEntryId = result.idMap.entries[entry.id];
	const dstKoDraft = await dst.monti.entries.get({ id: newEntryId, locale: "ko", draft: true });
	const dstKoPub = await dst.monti.entries.get({ id: newEntryId, locale: "ko" });
	const dstEnPub = await dst.monti.entries.get({ id: newEntryId, locale: "en" });
	const dstTpl = (await dst.monti.templates.list({ collection: "posts" }))[0];

	// TRF-IMP-1.1
	expect({ counts: result.counts, skipped: result.skipped, warnings: result.warnings }).toEqual({
		counts: { foldersCreated: 3, foldersReused: 0, media: 1, templates: 1, entries: 1 },
		skipped: [],
		warnings: [],
	});
	// TRF-IMP-1.2
	expect({
		mediaExists: (await dst.monti.media.get({ id: newMediaId })).filename,
		folderId: dstKoDraft.folder_id,
		tplMediaId: dstTpl.content.blocks[0].attrs?.mediaId,
	}).toEqual({
		mediaExists: "cover.png",
		folderId: result.idMap.folders[subDir.id],
		tplMediaId: newMediaId,
	});
	// TRF-IMP-1.3
	expect({
		koDraftTitle: dstKoDraft.fields.title,
		koPubTitle: dstKoPub.fields.title,
		koPubAt: dstKoPub.published_at?.toISOString(),
		koState: dstKoDraft.locales.ko,
		enPubTitle: dstEnPub.fields.title,
		enPubAt: dstEnPub.published_at?.toISOString(),
		enState: dstKoDraft.locales.en,
	}).toEqual({
		koDraftTitle: "수정 초안",
		koPubTitle: "발행 제목",
		koPubAt: "2026-12-05T00:00:00.000Z",
		koState: "changed",
		enPubTitle: "English Live",
		enPubAt: "2026-12-06T00:00:00.000Z",
		enState: "published",
	});
	const publishEvents = events.filter((event) => event.operation === "entries.publish");
	// TRF-IMP-1.4
	expect(publishEvents.map((event) => event.input)).toEqual(
		["en", "ko"].map((locale) => {
			const publishIndex = events.findIndex(
				(event) => event.operation === "entries.publish" && (event.input as { locale: string }).locale === locale,
			);
			const previousUpdate = events
				.slice(0, Math.max(0, publishIndex))
				.findLast(
					(event) =>
						event.operation === "entries.update" &&
						(event.output as Entry).id === newEntryId &&
						(event.output as Entry).locale === locale,
				);
			return {
				id: newEntryId,
				locale,
				expected_version: (previousUpdate?.output as Entry | undefined)?.version,
				expected_published_version: null,
				published_at: locale === "en" ? "2026-12-06T00:00:00.000Z" : "2026-12-05T00:00:00.000Z",
			};
		}),
	);
});

it("TRF-IMP-2 서로 가리키는 순환 관계와 자기 자신 관계, 조건부 하위 관계 필드를 가진 글들을 한 트랜잭션에 복원한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const idA = randomUUID();
	const idB = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: idA,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "a",
							fields: {
								title: "A",
								related: idB,
								links: [idA, idB],
								kind: { option: "article", fields: { pick: idB } },
							},
						},
					},
				},
			},
			{
				id: idB,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: { draft: { slug: "b", fields: { title: "B", related: idA } } },
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const newA = result.idMap.entries[idA];
	const newB = result.idMap.entries[idB];
	const readA = await monti.entries.get({ id: newA, locale: "ko", draft: true });
	const readB = await monti.entries.get({ id: newB, locale: "ko", draft: true });

	// TRF-IMP-2.1
	expect(Object.keys(result.idMap.entries).sort()).toEqual([idA, idB].sort());
	// TRF-IMP-2.2
	expect({ a: readA.fields, b: readB.fields }).toEqual({
		a: { title: "A", related: newB, links: [newA, newB], kind: { option: "article", fields: { pick: newB } } },
		b: { title: "B", related: newA },
	});
});

it("TRF-IMP-3 한 글의 발행본 슬러그가 다른 글의 작업본 슬러그와 맞물린 변경본 번들도 충돌 없이 복원한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const id1 = randomUUID();
	const id2 = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: id1,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: { slug: "beta", fields: { title: "초안 베타" } },
						published: {
							published_at: "2026-12-01T00:00:00.000Z",
							copy: { slug: "alpha", fields: { title: "발행 알파" } },
						},
					},
				},
			},
			{
				id: id2,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: { draft: { slug: "alpha", fields: { title: "새 초안 알파" } } },
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const pub1 = await monti.entries.get({ id: result.idMap.entries[id1], locale: "ko" });
	const draft1 = await monti.entries.get({ id: result.idMap.entries[id1], locale: "ko", draft: true });
	const draft2 = await monti.entries.get({ id: result.idMap.entries[id2], locale: "ko", draft: true });

	// TRF-IMP-3.1
	expect(result.counts.entries).toBe(2);
	// TRF-IMP-3.2
	expect({ pub1: pub1.slug, draft1: draft1.slug, draft2: draft2.slug }).toEqual({
		pub1: "alpha",
		draft1: "beta",
		draft2: "alpha",
	});
});

it("TRF-IMP-4 대상 DB에 같은 범위·부모·이름의 활성 폴더가 이미 있으면 새로 만들지 않고 재사용한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const existing = await monti.folders.create({ scope: "posts", name: "News" });
	const oldRoot = randomUUID();
	const oldChild = randomUUID();
	const entryId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [
			{ id: oldRoot, scope: "posts", name: "News", parent_id: null },
			{ id: oldChild, scope: "posts", name: "2026", parent_id: oldRoot },
		],
		media: [],
		templates: [],
		entries: [
			{
				id: entryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: oldChild,
				locales: { ko: { draft: { slug: "n1", fields: { title: "N1" } } } },
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const folders = await monti.folders.list({ scope: "posts" });
	const child = folders.find((f) => f.id === result.idMap.folders[oldChild]);

	// TRF-IMP-4.1
	expect({ reused: result.counts.foldersReused, created: result.counts.foldersCreated }).toEqual({
		reused: 1,
		created: 1,
	});
	// TRF-IMP-4.2
	expect({ mappedRoot: result.idMap.folders[oldRoot], childParent: child?.parent_id }).toEqual({
		mappedRoot: existing.id,
		childParent: existing.id,
	});
});

it("TRF-IMP-5 번들과 `mediaKeys`에 대문자 UUID가 섞여 있어도 소문자로 정규화해 새 ID로 매핑한다", async () => {
	const { monti } = await openSite({ schema: blogSchema });
	const oldMediaLower = randomUUID();
	const mediaFolderLower = randomUUID();
	const mediaFolderUpper = mediaFolderLower.toUpperCase();
	const oldMediaUpper = oldMediaLower.toUpperCase();
	const bytes = new Uint8Array([7, 8]);
	const ticket = await monti.media.startUpload({ mime_type: "image/png", size: 2 });
	await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: Uint8Array.from(bytes).buffer });
	const entryId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [{ id: mediaFolderUpper, scope: "media", name: "Assets", parent_id: null }],
		media: [
			{
				id: oldMediaUpper,
				folder_id: mediaFolderUpper,
				filename: "up.png",
				mime_type: "image/png",
				size: 2,
				width: null,
				height: null,
			},
		],
		templates: [],
		entries: [
			{
				id: entryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "upper",
							fields: { title: "Upper", cover: oldMediaUpper },
							body: {
								blocks: [
									{ id: "b1", type: "image", attrs: { mediaId: oldMediaUpper } },
									{ id: "b2", type: "file", attrs: { mediaIds: [oldMediaUpper] } },
								],
							},
						},
					},
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle, mediaKeys: { [oldMediaUpper]: ticket.key } });
	const newMediaId = result.idMap.media[oldMediaLower];
	const newMediaFolderId = result.idMap.folders[mediaFolderLower];
	const media = await monti.media.get({ id: newMediaId });
	const entry = await monti.entries.get({ id: result.idMap.entries[entryId], locale: "ko", draft: true });

	// TRF-IMP-5.1
	expect({
		mediaFolderId: media.folder_id,
		cover: entry.fields.cover,
		bodyMediaId: entry.body?.blocks[0].attrs?.mediaId,
		galleryMediaIds: entry.body?.blocks[1].attrs?.mediaIds,
		warnings: result.warnings,
	}).toEqual({
		mediaFolderId: newMediaFolderId,
		cover: newMediaId,
		bodyMediaId: newMediaId,
		galleryMediaIds: [newMediaId],
		warnings: [],
	});
});

it("TRF-IMP-6 대상 DB에 같은 이름의 템플릿이 이미 있으면 트랜잭션 전체를 롤백한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	await monti.templates.create({ collection: "posts", name: "기본", content: paragraphDoc("기존") });
	const bundle: TransferBundle = {
		version: 1,
		folders: [{ id: randomUUID(), scope: "posts", name: "NewDir", parent_id: null }],
		media: [],
		templates: [{ id: randomUUID(), collection: "posts", name: "기본", content: paragraphDoc("충돌") }],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "fresh", fields: { title: "Fresh" } } } },
			},
		],
	};

	const code = await errorCodeOf(dataOf(monti).import({ bundle }));

	// TRF-IMP-6.1
	expect(code).toBe("CONFLICT");
	// TRF-IMP-6.2
	expect({
		folders: await monti.folders.list({ scope: "posts" }),
		entries: (await monti.entries.list({ collection: "posts", draft: true })).items,
	}).toEqual({ folders: [], entries: [] });
});

it("TRF-IMP-7 대상 DB에 같은 슬러그의 글이 이미 있으면 트랜잭션 전체를 롤백한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	await monti.entries.create({ collection: "posts", locale: "ko", slug: "hello", fields: { title: "Existing" } });
	const bundle: TransferBundle = {
		version: 1,
		folders: [{ id: randomUUID(), scope: "posts", name: "NewDir", parent_id: null }],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "other", fields: { title: "Other" } } } },
			},
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "hello", fields: { title: "Dup" } } } },
			},
		],
	};

	const code = await errorCodeOf(dataOf(monti).import({ bundle }));

	// TRF-IMP-7.1
	expect(code).toBe("CONFLICT");
	// TRF-IMP-7.2
	expect({
		folders: await monti.folders.list({ scope: "posts" }),
		slugs: (await monti.entries.list({ collection: "posts", draft: true })).items.map((e) => e.slug),
	}).toEqual({ folders: [], slugs: ["hello"] });
});

it("TRF-IMP-8 `mediaKeys`에 번들에 없는 미디어 ID나 빈 키가 있거나 스토리지가 미설정이면 거절한다", async () => {
	const withStorage = await openSite({ schema: blogSchema });
	const noStorage = await openSite({ schema: blogSchema, withStorage: false });
	const mediaId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [
			{ id: mediaId, folder_id: null, filename: "a.png", mime_type: "image/png", size: 1, width: null, height: null },
		],
		templates: [],
		entries: [],
	};

	const codes = [
		await errorCodeOf(dataOf(withStorage.monti).import({ bundle, mediaKeys: { [randomUUID()]: "k1" } })),
		await errorCodeOf(dataOf(withStorage.monti).import({ bundle, mediaKeys: { [mediaId]: "" } })),
		await errorCodeOf(dataOf(noStorage.monti).import({ bundle, mediaKeys: { [mediaId]: "k1" } })),
	];

	// TRF-IMP-8.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// TRF-IMP-8.2
	expect((await withStorage.monti.media.list()).total).toBe(0);
});

it("TRF-SCH-1 대상 스키마에서 지워진 필드, 사라진 조건부 분기·하위 필드, 꺼진 본문은 제거하고 경고로 남긴 뒤 저장한다", async () => {
	const targetSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				body: false,
				fields: {
					title: { type: "text" },
					kind: { type: "conditional", options: { keep: { fields: { keptSub: { type: "text" } } } } },
				},
			},
		},
	};
	const { monti } = await openSite({ schema: targetSchema, withStorage: false });
	const id1 = randomUUID();
	const id2 = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: id1,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "e1",
							fields: { title: "One", legacy: "drop", kind: { option: "gone", fields: {} } },
							body: paragraphDoc("drop body"),
						},
					},
				},
			},
			{
				id: id2,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "e2",
							fields: { title: "Two", kind: { option: "keep", fields: { keptSub: "ok", oldSub: "drop" } } },
						},
					},
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const e1 = await monti.entries.get({ id: result.idMap.entries[id1], locale: "ko", draft: true });
	const e2 = await monti.entries.get({ id: result.idMap.entries[id2], locale: "ko", draft: true });

	// TRF-SCH-1.1
	expect({ e1Fields: e1.fields, e1Body: e1.body, e2Fields: e2.fields }).toEqual({
		e1Fields: { title: "One" },
		e1Body: undefined,
		e2Fields: { title: "Two", kind: { option: "keep", fields: { keptSub: "ok" } } },
	});
	// TRF-SCH-1.2
	expect(result.warnings).toEqual(
		expect.arrayContaining([
			{ kind: "dropped_field", collection: "posts", entryId: id1, locale: "ko", path: "legacy" },
			{ kind: "dropped_field", collection: "posts", entryId: id1, locale: "ko", path: "kind.gone" },
			{ kind: "dropped_body", collection: "posts", entryId: id1, locale: "ko" },
			{ kind: "dropped_field", collection: "posts", entryId: id2, locale: "ko", path: "kind.keep.oldSub" },
		]),
	);
});

it("TRF-SCH-2 본문 검사에 걸린 글과 템플릿만 건너뛰고 나머지 유효한 글·템플릿은 정상 저장한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	let deepBlock: Record<string, unknown> = { id: "leaf", type: "paragraph", content: [{ type: "text", text: "deep" }] };
	for (let i = 32; i >= 1; i -= 1) deepBlock = { id: `q${i}`, type: "quote", children: [deepBlock] };
	const goodEntryId = randomUUID();
	const badBlockId = randomUUID();
	const deepId = randomUUID();
	const goodTplId = randomUUID();
	const badTplId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [
			{ id: goodTplId, collection: "posts", name: "Good", content: paragraphDoc("ok") },
			{ id: badTplId, collection: "posts", name: "Bad", content: { blocks: [{ id: "x", type: "unknownWidget" }] } },
		],
		entries: [
			{
				id: goodEntryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "good", fields: { title: "Good" }, body: paragraphDoc("ok") } } },
			},
			{
				id: badBlockId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: { draft: { slug: "bad-ko", fields: { title: "Bad" }, body: paragraphDoc("ok") } },
					en: {
						draft: {
							slug: "bad-en",
							fields: { title: "Bad" },
							body: { blocks: [{ id: "u1", type: "unknownWidget" }] },
						},
					},
				},
			},
			{
				id: deepId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: { draft: { slug: "deep", fields: { title: "Deep" }, body: { blocks: [deepBlock] } as unknown as Doc } },
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });

	// TRF-SCH-2.1
	expect({
		entries: (await monti.entries.list({ collection: "posts", draft: true })).items.map((e) => e.slug),
		templates: (await monti.templates.list({ collection: "posts" })).map((t) => t.name),
	}).toEqual({ entries: ["good"], templates: ["Good"] });
	// TRF-SCH-2.2
	expect(
		result.skipped.map((item) => ({
			kind: item.kind,
			id: item.id,
			reason: item.reason,
			hasIssues: item.reason === "invalid_body" && item.issues.length > 0,
		})),
	).toEqual(
		expect.arrayContaining([
			{ kind: "template", id: badTplId, reason: "invalid_body", hasIssues: true },
			{ kind: "entry", id: badBlockId, reason: "invalid_body", hasIssues: true },
			{ kind: "entry", id: deepId, reason: "invalid_body", hasIssues: true },
		]),
	);
});

it("TRF-SCH-3 건너뛴 글, 다른 컬렉션의 글, `mediaKeys`에 없는 미디어를 가리키는 참조는 제거하고 경고로 남긴 뒤 저장한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const skippedId = randomUUID();
	const otherPostId = randomUUID();
	const goodId = randomUUID();
	const missingMediaId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: skippedId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "broken",
							fields: { title: "Broken" },
							body: { blocks: [{ id: "u", type: "unknownBlock" }] },
						},
					},
				},
			},
			{
				id: otherPostId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "other", fields: { title: "Other" } } } },
			},
			{
				id: goodId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: {
							slug: "good",
							fields: { title: "Good", related: skippedId, author: otherPostId, cover: missingMediaId },
							body: {
								blocks: [
									{ id: "img", type: "image", attrs: { mediaId: missingMediaId } },
									{ id: "gal", type: "file", attrs: { mediaIds: [missingMediaId] } },
								],
							},
						},
					},
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const saved = await monti.entries.get({ id: result.idMap.entries[goodId], locale: "ko", draft: true });

	// TRF-SCH-3.1
	expect({
		fields: saved.fields,
		bodyAttrs: saved.body?.blocks[0].attrs,
		galleryAttrs: saved.body?.blocks[1].attrs,
	}).toEqual({
		fields: { title: "Good" },
		bodyAttrs: {},
		galleryAttrs: { mediaIds: [] },
	});
	// TRF-SCH-3.2
	expect(result.warnings).toEqual(
		expect.arrayContaining([
			{
				kind: "dropped_reference",
				target: "entry",
				id: goodId,
				collection: "posts",
				locale: "ko",
				path: "body",
				refId: missingMediaId,
			},
			{
				kind: "dropped_reference",
				target: "entry",
				id: goodId,
				collection: "posts",
				locale: "ko",
				path: "related",
				refId: skippedId,
			},
			{
				kind: "dropped_reference",
				target: "entry",
				id: goodId,
				collection: "posts",
				locale: "ko",
				path: "author",
				refId: otherPostId,
			},
			{
				kind: "dropped_reference",
				target: "entry",
				id: goodId,
				collection: "posts",
				locale: "ko",
				path: "cover",
				refId: missingMediaId,
			},
		]),
	);
});

it("TRF-SCH-4 참조 정리로 필수 필드가 비게 된 발행 글은 전체 롤백 대신 초안으로 낮춰 저장하고 경고로 남긴다", async () => {
	const reqSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: { fields: { title: { type: "text", required: true }, cover: { type: "media", required: true } } },
		},
	};
	const { monti } = await openSite({ schema: reqSchema, withStorage: false });
	const entryId = randomUUID();
	const mediaId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: entryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: { slug: "need-cover", fields: { title: "Hello", cover: mediaId } },
						published: { published_at: "2026-12-01T00:00:00.000Z" },
					},
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const saved = await monti.entries.get({ id: result.idMap.entries[entryId], locale: "ko", draft: true });

	// TRF-SCH-4.1
	expect(saved.locales.ko).toBe("draft");
	// TRF-SCH-4.2
	expect(result.warnings).toEqual(
		expect.arrayContaining([
			{
				kind: "dropped_reference",
				target: "entry",
				id: entryId,
				collection: "posts",
				locale: "ko",
				path: "cover",
				refId: mediaId,
			},
			{ kind: "downgraded_to_draft", collection: "posts", entryId, locale: "ko", missing: ["fields.cover"] },
		]),
	);
});

it("TRF-SCH-5 대상 스키마에 없는 컬렉션의 폴더·템플릿·글은 건너뛰고 보고한다", async () => {
	const onlyPosts: Schema = { locales: ["ko"], collections: { posts: { fields: { title: { type: "text" } } } } };
	const { monti } = await openSite({ schema: onlyPosts, withStorage: false });
	const legacyFolder = randomUUID();
	const legacyTpl = randomUUID();
	const legacyEntry = randomUUID();
	const goodEntry = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [{ id: legacyFolder, scope: "legacy", name: "Old", parent_id: null }],
		media: [],
		templates: [{ id: legacyTpl, collection: "legacy", name: "OldT", content: paragraphDoc("x") }],
		entries: [
			{
				id: legacyEntry,
				collection: "legacy",
				source_locale: "ko",
				folder_id: legacyFolder,
				locales: { ko: { draft: { slug: "l1", fields: {} } } },
			},
			{
				id: goodEntry,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "p1", fields: { title: "OK" } } } },
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });

	// TRF-SCH-5.1
	expect((await monti.entries.list({ collection: "posts", draft: true })).total).toBe(1);
	// TRF-SCH-5.2
	expect(result.skipped).toEqual(
		expect.arrayContaining([
			{ kind: "folder", id: legacyFolder, scope: "legacy", name: "Old", reason: "unknown_collection" },
			{ kind: "template", id: legacyTpl, collection: "legacy", name: "OldT", reason: "unknown_collection" },
			{ kind: "entry", id: legacyEntry, collection: "legacy", reason: "unknown_collection" },
		]),
	);
});

it("TRF-SCH-6 대상 스키마에 없는 원문 언어 글은 건너뛰고, 추가 번역 언어만 없는 경우는 그 언어만 제외하고 저장한다", async () => {
	const koOnly: Schema = { locales: ["ko"], collections: { posts: { fields: { title: { type: "text" } } } } };
	const { monti } = await openSite({ schema: koOnly, withStorage: false });
	const jaEntry = randomUUID();
	const koEnEntry = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: jaEntry,
				collection: "posts",
				source_locale: "ja",
				folder_id: null,
				locales: { ja: { draft: { slug: "ja", fields: { title: "JA" } } } },
			},
			{
				id: koEnEntry,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: { draft: { slug: "ko", fields: { title: "KO" } } },
					en: { draft: { slug: "en", fields: { title: "EN" } } },
				},
			},
		],
	};

	const result = await dataOf(monti).import({ bundle });
	const saved = await monti.entries.get({ id: result.idMap.entries[koEnEntry], locale: "ko", draft: true });

	// TRF-SCH-6.1
	expect(result.skipped).toEqual([{ kind: "entry", id: jaEntry, collection: "posts", reason: "unknown_locale" }]);
	// TRF-SCH-6.2
	expect({ locales: Object.keys(saved.locales), warnings: result.warnings }).toEqual({
		locales: ["ko"],
		warnings: [{ kind: "dropped_locale", collection: "posts", entryId: koEnEntry, locale: "en" }],
	});
});

it("TRF-SCH-7 남아 있는 필드의 값이 대상 스키마의 타입이나 제약에 맞지 않으면 문제 글 ID를 밝혀 전체를 롤백한다", async () => {
	const numSchema: Schema = { locales: ["ko"], collections: { posts: { fields: { count: { type: "number" } } } } };
	const { monti } = await openSite({ schema: numSchema, withStorage: false });
	const badId = randomUUID();
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "ok", fields: { count: 1 } } } },
			},
			{
				id: badId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "bad", fields: { count: "not-a-number" } } } },
			},
		],
	};

	const error = await dataOf(monti)
		.import({ bundle })
		.then(
			() => undefined,
			(err: { code?: string; message?: string }) => err,
		);

	// TRF-SCH-7.1
	expect({ code: error?.code, hasId: error?.message?.includes(badId) }).toEqual({ code: "BAD_REQUEST", hasId: true });
	// TRF-SCH-7.2
	expect((await monti.entries.list({ collection: "posts", draft: true })).total).toBe(0);
});

it("TRF-DRY-1 `monti.dryRun`으로 `data.import`를 실행하면 `mediaKeys` 검증까지 수행한 뒤 전부 롤백하고 업로드 티켓도 보존한다", async () => {
	const reqSchema: Schema = {
		locales: ["ko"],
		collections: {
			posts: {
				body: true,
				fields: { title: { type: "text", required: true }, cover: { type: "media", required: true } },
			},
		},
	};
	const { monti, db } = await openSite({ schema: reqSchema });
	const oldMediaId = randomUUID();
	const oldFolderId = randomUUID();
	const bytes = new Uint8Array([1, 2, 3]);
	const ticket = await monti.media.startUpload({ mime_type: "image/png", size: 3 });
	await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: Uint8Array.from(bytes).buffer });
	const bundle: TransferBundle = {
		version: 1,
		folders: [{ id: oldFolderId, scope: "posts", name: "DryDir", parent_id: null }],
		media: [
			{ id: oldMediaId, folder_id: null, filename: "c.png", mime_type: "image/png", size: 3, width: 10, height: 10 },
		],
		templates: [{ id: randomUUID(), collection: "posts", name: "T1", content: paragraphDoc("tpl") }],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: oldFolderId,
				locales: {
					ko: {
						draft: { slug: "dry-post", fields: { title: "Dry", cover: oldMediaId } },
						published: { published_at: "2026-12-01T00:00:00.000Z" },
					},
				},
			},
		],
	};
	const listener = vi.fn();
	monti.onEvent(listener);

	const preview = await monti.dryRun((tx) => dataOf(tx).import({ bundle, mediaKeys: { [oldMediaId]: ticket.key } }));
	const looseAfterDry = await db
		.selectFrom("loose_files")
		.select(["key", "kind"])
		.where("key", "=", ticket.key)
		.execute();
	const countsAfterDry = {
		folders: (await db.selectFrom("folders").selectAll().execute()).length,
		media: (await db.selectFrom("media").selectAll().execute()).length,
		uses: (await db.selectFrom("media_uses").selectAll().execute()).length,
		templates: (await db.selectFrom("templates").selectAll().execute()).length,
		posts: (await sql`select id from posts`.execute(db)).rows.length,
		postsData: (await sql`select entry_id from posts_data`.execute(db)).rows.length,
	};

	// TRF-DRY-1.1
	expect(preview.counts).toEqual({ foldersCreated: 1, foldersReused: 0, media: 1, templates: 1, entries: 1 });
	// TRF-DRY-1.2
	expect({ countsAfterDry, events: listener.mock.calls.length }).toEqual({
		countsAfterDry: { folders: 0, media: 0, uses: 0, templates: 0, posts: 0, postsData: 0 },
		events: 0,
	});
	// TRF-DRY-1.3
	expect(looseAfterDry).toEqual([{ key: ticket.key, kind: "upload" }]);
});

it("TRF-DRY-2 `monti.dryRun`에서도 대상 DB와의 슬러그·템플릿 충돌을 동일하게 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	await monti.entries.create({ collection: "posts", locale: "ko", slug: "hello", fields: { title: "Old" } });
	await monti.templates.create({ collection: "posts", name: "기본", content: paragraphDoc("old") });
	const slugBundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "hello", fields: { title: "Dup" } } } },
			},
		],
	};
	const tplBundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [{ id: randomUUID(), collection: "posts", name: "기본", content: paragraphDoc("dup") }],
		entries: [],
	};

	const codes = [
		await errorCodeOf(monti.dryRun((tx) => dataOf(tx).import({ bundle: slugBundle }))),
		await errorCodeOf(monti.dryRun((tx) => dataOf(tx).import({ bundle: tplBundle }))),
	];

	// TRF-DRY-2.1
	expect(codes).toEqual(["CONFLICT", "CONFLICT"]);
});

it("TRF-DRY-3 `transfer()` 플러그인의 `data.export`와 `data.import`는 `specOf`와 `monti.spec()`에서 유효한 JSON Schema 명세로 노출된다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });

	const fromSpecOf = specOf([transfer()]).filter((s) => s.name.startsWith("data."));
	const fromMonti = monti.spec().filter((s) => s.name.startsWith("data."));

	// TRF-DRY-3.1
	expect({
		specOf: fromSpecOf.map((s) => ({ name: s.name, kind: s.kind })),
		montiSpec: fromMonti.map((s) => ({ name: s.name, kind: s.kind })),
	}).toEqual({
		specOf: [
			{ name: "data.export", kind: "read" },
			{ name: "data.import", kind: "write" },
		],
		montiSpec: [
			{ name: "data.export", kind: "read" },
			{ name: "data.import", kind: "write" },
		],
	});
	const summarize = (list: typeof fromSpecOf) =>
		list.map((s) => ({
			name: s.name,
			type: s.input.type,
			props: Object.keys((s.input.properties as Record<string, unknown> | undefined) ?? {}).sort(),
		}));
	// TRF-DRY-3.2
	expect({ specOf: summarize(fromSpecOf), montiSpec: summarize(fromMonti) }).toEqual({
		specOf: [
			{ name: "data.export", type: "object", props: ["collections", "includeMedia"] },
			{ name: "data.import", type: "object", props: ["bundle", "mediaKeys"] },
		],
		montiSpec: [
			{ name: "data.export", type: "object", props: ["collections", "includeMedia"] },
			{ name: "data.import", type: "object", props: ["bundle", "mediaKeys"] },
		],
	});
});

it("TRF-SEC-1 폴더 부모 순환·없는 부모·다른 범위 폴더 참조나 중복 ID가 들어 있는 번들은 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const f1 = randomUUID();
	const f2 = randomUUID();
	const mediaFolder = randomUUID();
	const dupId = randomUUID();
	const bundles: TransferBundle[] = [
		{
			version: 1,
			folders: [
				{ id: f1, scope: "posts", name: "A", parent_id: f2 },
				{ id: f2, scope: "posts", name: "B", parent_id: f1 },
			],
			media: [],
			templates: [],
			entries: [],
		},
		{
			version: 1,
			folders: [{ id: f1, scope: "posts", name: "Orphan", parent_id: randomUUID() }],
			media: [],
			templates: [],
			entries: [],
		},
		{
			version: 1,
			folders: [{ id: mediaFolder, scope: "media", name: "M", parent_id: null }],
			media: [],
			templates: [],
			entries: [
				{
					id: randomUUID(),
					collection: "posts",
					source_locale: "ko",
					folder_id: mediaFolder,
					locales: { ko: { draft: { slug: "x", fields: { title: "X" } } } },
				},
			],
		},
		{
			version: 1,
			folders: [],
			media: [],
			templates: [],
			entries: [
				{
					id: dupId,
					collection: "posts",
					source_locale: "ko",
					folder_id: null,
					locales: { ko: { draft: { slug: "a", fields: { title: "A" } } } },
				},
				{
					id: dupId,
					collection: "posts",
					source_locale: "ko",
					folder_id: null,
					locales: { ko: { draft: { slug: "b", fields: { title: "B" } } } },
				},
			],
		},
	];

	const codes = await Promise.all(bundles.map((bundle) => errorCodeOf(dataOf(monti).import({ bundle }))));

	// TRF-SEC-1.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// TRF-SEC-1.2
	expect({
		folders: (await monti.folders.list({ scope: "posts" })).length,
		entries: (await monti.entries.list({ collection: "posts", draft: true })).total,
	}).toEqual({ folders: 0, entries: 0 });
});

it("TRF-SEC-2 같은 슬러그 글이 담긴 번들을 동시에 두 번 `data.import`하면 하나만 성공하고 다른 하나는 롤백된다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "same-slug", fields: { title: "Same" } } } },
			},
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: null, fields: { title: "Extra" } } } },
			},
		],
	};

	const outcomes = await Promise.allSettled([dataOf(monti).import({ bundle }), dataOf(monti).import({ bundle })]);
	const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
	const rejected = outcomes.filter((o) => o.status === "rejected");

	// TRF-SEC-2.1
	expect({
		fulfilled: fulfilled.length,
		rejectedCode: (rejected[0] as PromiseRejectedResult | undefined)?.reason?.code,
	}).toEqual({ fulfilled: 1, rejectedCode: "CONFLICT" });
	// TRF-SEC-2.2
	expect((await monti.entries.list({ collection: "posts", draft: true })).total).toBe(2);
});

it("TRF-SEC-3 NUL 문자, 발행본 전용 본문, 또는 64단계를 넘는 깊은 JSON이 들어 있는 번들은 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	let deep: Record<string, unknown> = { leaf: 1 };
	for (let i = 0; i < 70; i += 1) deep = { nested: deep };
	const nulBundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "n", fields: { title: "bad\u0000" } } } },
			},
		],
	};
	const pubBodyOnly: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: { slug: "p", fields: { title: "P" } },
						published: {
							published_at: "2026-12-01T00:00:00.000Z",
							copy: { slug: "p", fields: { title: "P" }, body: paragraphDoc("x") },
						},
					},
				},
			},
		],
	};
	const deepBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: [
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "d", fields: { extra: deep } } } },
			},
		],
	} as unknown as TransferBundle;

	const codes = [
		await errorCodeOf(dataOf(monti).import({ bundle: nulBundle })),
		await errorCodeOf(dataOf(monti).import({ bundle: pubBodyOnly })),
		await errorCodeOf(dataOf(monti).import({ bundle: deepBundle })),
	];

	// TRF-SEC-3.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// TRF-SEC-3.2
	expect((await monti.entries.list({ collection: "posts", draft: true })).total).toBe(0);
});
