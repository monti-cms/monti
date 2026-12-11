import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Doc, Schema } from "@monti-cms/core";
import { afterEach, expect, it, vi } from "vitest";
import { createTestSite, errorCodeOf, type TestSite, uploadAndCreateMedia } from "../__test__/env";
import { jsonFormat } from "../format/json";
import { dirSource, dirTarget } from "../store/dir";
import { memoryStore } from "../store/memory";
import type { FormatWriteContext, TransferBundle, TransferFormat } from "../types";
import { dataOf, exportTo, importFrom } from "./run";

const sites: TestSite[] = [];
const dirs: string[] = [];

async function openSite(options: Parameters<typeof createTestSite>[0]): Promise<TestSite> {
	const site = await createTestSite(options);
	sites.push(site);
	return site;
}

async function makeTempDir(): Promise<string> {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-transfer-files-"));
	dirs.push(dir);
	return dir;
}

afterEach(async () => {
	while (sites.length > 0) {
		const site = sites.pop();
		if (site !== undefined) await site.drop();
	}
	while (dirs.length > 0) {
		const dir = dirs.pop();
		if (dir !== undefined) await rm(dir, { recursive: true, force: true });
	}
});

const blogSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: {
			body: true,
			fields: { title: { type: "text", required: true }, cover: { type: "media" } },
		},
	},
};

function paragraphDoc(text: string): Doc {
	return { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text }] }] };
}

it("TRF-FIL-1 `exportTo`가 `data.export` 결과와 미디어 바이너리를 함께 저장하고 번들의 미디어 항목을 상대 `file` 경로로 바꾼다", async () => {
	const { monti, schema } = await openSite({ schema: blogSchema });
	const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10]);
	const binBytes = new Uint8Array([1, 2, 3, 4]);
	const folder = await monti.folders.create({ scope: "media", name: "Assets" });
	const m1 = await uploadAndCreateMedia(monti, {
		filename: "hero.png",
		mime_type: "image/png",
		bytes: imgBytes,
		folder_id: folder.id,
	});
	const m2 = await uploadAndCreateMedia(monti, {
		filename: "readme",
		mime_type: "application/octet-stream",
		bytes: binBytes,
	});
	await monti.entries.create({ collection: "posts", locale: "ko", slug: "p1", fields: { title: "P1", cover: m1.id } });
	const store = memoryStore();

	const result = await exportTo(monti, store);
	const bundle = await jsonFormat.read(store, { schema, docOptions: {} });
	const byId = new Map(bundle.media.map((m) => [m.id, m]));

	// TRF-FIL-1.1
	expect(result).toEqual({ format: "json", counts: { folders: 1, media: 2, templates: 0, entries: 1 } });
	// TRF-FIL-1.2
	expect({
		m1File: byId.get(m1.id)?.file,
		m2File: byId.get(m2.id)?.file,
		hasUrls: bundle.media.some((m) => m.url !== undefined),
	}).toEqual({
		m1File: `media/${m1.id}.png`,
		m2File: `media/${m2.id}`,
		hasUrls: false,
	});
	// TRF-FIL-1.3
	expect({
		b1: await store.read(`media/${m1.id}.png`),
		b2: await store.read(`media/${m2.id}`),
	}).toEqual({ b1: imgBytes, b2: binBytes });
});

it("TRF-FIL-2 `exportTo`에 사용자 정의 `TransferFormat`을 넘기면 서버 비밀 객체 없이 `docOptions`만 전달해 기록한다", async () => {
	const customBlocks = [{ type: "callout", holds: "blocks" as const }];
	const { monti } = await openSite({ schema: blogSchema, blocks: customBlocks });
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "Custom" } });
	let receivedCtx: FormatWriteContext | undefined;
	const customFormat: TransferFormat = {
		name: "custom",
		async write(bundle, target, ctx) {
			receivedCtx = ctx;
			await target.write("out.txt", String(bundle.entries.length));
		},
		async read() {
			return { version: 1, folders: [], media: [], templates: [], entries: [] };
		},
	};
	const store = memoryStore();

	const result = await exportTo(monti, store, { format: customFormat });

	// TRF-FIL-2.1
	expect({
		ctxKeys: Object.keys(receivedCtx ?? {}),
		blocks: receivedCtx?.docOptions.blocks,
		written: new TextDecoder().decode((await store.read("out.txt")) ?? undefined),
	}).toEqual({
		ctxKeys: ["docOptions"],
		blocks: customBlocks,
		written: "1",
	});
	// TRF-FIL-2.2
	expect(result.format).toBe("custom");
});

it("TRF-FIL-3 미디어 원본 파일 이름에 경로 구분자나 상위 폴더 이동이 들어 있어도 안전한 번들 경로에 저장한다", async () => {
	const { monti, schema } = await openSite({ schema: blogSchema });
	const m1 = await uploadAndCreateMedia(monti, {
		filename: "../../etc/passwd",
		mime_type: "text/plain",
		bytes: new Uint8Array([1]),
	});
	const m2 = await uploadAndCreateMedia(monti, {
		filename: "여름/휴가.PNG",
		mime_type: "image/png",
		bytes: new Uint8Array([2]),
	});
	const store = memoryStore();

	await exportTo(monti, store);
	const bundle = await jsonFormat.read(store, { schema, docOptions: {} });
	const byId = new Map(bundle.media.map((m) => [m.id, m]));

	// TRF-FIL-3.1
	expect({ f1: byId.get(m1.id)?.file, f2: byId.get(m2.id)?.file }).toEqual({
		f1: `media/${m1.id}`,
		f2: `media/${m2.id}.png`,
	});
	// TRF-FIL-3.2
	expect({ n1: byId.get(m1.id)?.filename, n2: byId.get(m2.id)?.filename }).toEqual({
		n1: "../../etc/passwd",
		n2: "여름/휴가.PNG",
	});
});

it("TRF-FIL-4 미디어 다운로드 주소가 `http:`·`https:`가 아니거나 리다이렉트를 응답하거나 `maxMediaBytes`를 넘으면 거절한다", async () => {
	const { monti, storageServer } = await openSite({ schema: blogSchema });
	await uploadAndCreateMedia(monti, {
		filename: "a.bin",
		mime_type: "application/octet-stream",
		bytes: new Uint8Array(16).fill(5),
	});

	storageServer?.setUrlBuilder(() => "file:///etc/passwd");
	const badScheme = await errorCodeOf(exportTo(monti, memoryStore()));

	storageServer?.setUrlBuilder(() => "not-a-valid-url");
	const badUrl = await errorCodeOf(exportTo(monti, memoryStore()));

	storageServer?.setUrlBuilder(undefined);
	storageServer?.setGetHandler((_req, res) => {
		res.statusCode = 302;
		res.setHeader("location", "http://127.0.0.1/other");
		res.end();
		return true;
	});
	const redirectCode = await errorCodeOf(exportTo(monti, memoryStore()));

	storageServer?.setGetHandler(undefined);
	const overLimit = await errorCodeOf(exportTo(monti, memoryStore(), { maxMediaBytes: 8 }));
	const exactOk = await exportTo(monti, memoryStore(), { maxMediaBytes: 16 });

	// TRF-FIL-4.1
	expect({
		codes: [badScheme, badUrl, redirectCode, overLimit],
		exactMedia: exactOk.counts.media,
	}).toEqual({
		codes: ["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"],
		exactMedia: 1,
	});
});

it("TRF-FIL-5 미디어 다운로드가 HTTP 오류로 실패할 때 오류 메시지에 URL 쿼리의 서명·비밀값을 노출하지 않는다", async () => {
	const { monti, storageServer } = await openSite({ schema: blogSchema });
	const media = await uploadAndCreateMedia(monti, {
		filename: "secret.png",
		mime_type: "image/png",
		bytes: new Uint8Array([1]),
	});
	storageServer?.setUrlBuilder((key, base) => `${base}/${key}?X-Amz-Signature=top-secret-sig&token=raw-secret`);
	storageServer?.setGetHandler((_req, res) => {
		res.statusCode = 403;
		res.end("forbidden");
		return true;
	});

	const message = await exportTo(monti, memoryStore()).then(
		() => "",
		(error: Error) => error.message,
	);

	// TRF-FIL-5.1
	expect(message.includes("403") && message.includes(media.id)).toBe(true);
	// TRF-FIL-5.2
	expect(message.includes("top-secret-sig") || message.includes("raw-secret")).toBe(false);
});

it("TRF-FIL-6 `exportTo`로 내보낸 디렉터리 번들(미디어 바이너리 포함)을 `importFrom`으로 빈 DB에 왕복 복원한다", async () => {
	const src = await openSite({ schema: blogSchema });
	const dst = await openSite({ schema: blogSchema });
	const root = await makeTempDir();
	const bytes1 = new Uint8Array([11, 22, 33]);
	const bytes2 = new Uint8Array([44, 55, 66, 77]);
	const postDir = await src.monti.folders.create({ scope: "posts", name: "Root" });
	const subDir = await src.monti.folders.create({ scope: "posts", name: "Child", parent_id: postDir.id });
	const m1 = await uploadAndCreateMedia(src.monti, { filename: "one.png", mime_type: "image/png", bytes: bytes1 });
	const m2 = await uploadAndCreateMedia(src.monti, {
		filename: "two.bin",
		mime_type: "application/octet-stream",
		bytes: bytes2,
	});
	const imgDoc: Doc = { blocks: [{ id: "b1", type: "image", attrs: { mediaId: m1.id } }] };
	await src.monti.templates.create({ collection: "posts", name: "기본", content: imgDoc });
	const entry = await src.monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "full-rt",
		folder_id: subDir.id,
		fields: { title: "발행 원문", cover: m1.id },
		body: imgDoc,
	});
	await src.monti.entries.publish({ id: entry.id, locale: "ko", published_at: "2026-12-01T00:00:00.000Z" });
	await src.monti.entries.update({ id: entry.id, locale: "ko", fields: { title: "수정 초안", cover: m1.id } });
	await src.monti.entries.addLocale({ id: entry.id, locale: "en", slug: "full-rt-en", fields: { title: "EN" } });
	await src.monti.entries.publish({ id: entry.id, locale: "en", published_at: "2026-12-02T00:00:00.000Z" });

	await exportTo(src.monti, dirTarget(root));
	const result = await importFrom(dst.monti, dirSource(root));
	const newM1 = await dst.monti.media.get({ id: result.idMap.media[m1.id] });
	const newM2 = await dst.monti.media.get({ id: result.idMap.media[m2.id] });
	const newEntry = await dst.monti.entries.get({ id: result.idMap.entries[entry.id], locale: "ko", status: "draft" });
	const newPubKo = await dst.monti.entries.get({
		id: result.idMap.entries[entry.id],
		locale: "ko",
		status: "published",
	});
	const restoredFolders = await dst.monti.folders.list({ scope: "posts" });
	const restoredRoot = restoredFolders.find((f) => f.name === "Root");
	const restoredChild = restoredFolders.find((f) => f.name === "Child");
	const restoredTemplates = await dst.monti.templates.list({ collection: "posts" });

	// TRF-FIL-6.1
	expect({
		format: result.format,
		dryRun: result.dryRun,
		counts: result.counts,
		skipped: result.skipped,
		warnings: result.warnings,
	}).toEqual({
		format: "json",
		dryRun: false,
		counts: { foldersCreated: 2, foldersReused: 0, media: 2, templates: 1, entries: 1 },
		skipped: [],
		warnings: [],
	});
	// TRF-FIL-6.2
	expect({
		bytes1: dst.storageServer?.objects.get(newM1.key)?.bytes,
		bytes2: dst.storageServer?.objects.get(newM2.key)?.bytes,
		childParentMatchesRoot: restoredChild?.parent_id === restoredRoot?.id && restoredRoot?.parent_id === null,
		entryInChildFolder: newEntry.folder_id === restoredChild?.id,
		templateMediaId: restoredTemplates[0]?.content.blocks[0]?.attrs?.mediaId,
		stateKo: newEntry.locales.ko,
		stateEn: newEntry.locales.en,
		draftTitle: newEntry.fields.title,
		publishedTitle: newPubKo.fields.title,
	}).toEqual({
		bytes1,
		bytes2,
		childParentMatchesRoot: true,
		entryInChildFolder: true,
		templateMediaId: newM1.id,
		stateKo: "changed",
		stateEn: "published",
		draftTitle: "수정 초안",
		publishedTitle: "발행 원문",
	});
});

it("TRF-FIL-7 `importFrom`에 사용자 정의 `TransferFormat`을 넘기면 해당 형식의 `read` 결과를 가져온다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const customFormat: TransferFormat = {
		name: "custom",
		async write() {},
		async read() {
			return {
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
						locales: { ko: { draft: { slug: "from-custom", fields: { title: "Custom" }, body: paragraphDoc("hi") } } },
					},
				],
			};
		},
	};

	const result = await importFrom(monti, memoryStore(), { format: customFormat });

	// TRF-FIL-7.1
	expect({
		format: result.format,
		entries: result.counts.entries,
		saved: (await monti.entries.list({ collection: "posts", status: "draft" })).items.map((e) => e.slug),
	}).toEqual({ format: "custom", entries: 1, saved: ["from-custom"] });
});

it("TRF-FIL-8 `importFrom`의 `dryRun: true`는 `data.import` 시험 실행 결과를 돌려주되 외부 업로드와 DB 변경은 전혀 남기지 않는다", async () => {
	const src = await openSite({ schema: blogSchema });
	const dst = await openSite({ schema: blogSchema });
	const root = await makeTempDir();
	const folder = await src.monti.folders.create({ scope: "posts", name: "F1" });
	await uploadAndCreateMedia(src.monti, { filename: "m.png", mime_type: "image/png", bytes: new Uint8Array([1, 2]) });
	await src.monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "p1",
		folder_id: folder.id,
		fields: { title: "P1" },
	});
	await exportTo(src.monti, dirTarget(root));
	const listener = vi.fn();
	dst.monti.onEvent(listener);

	const result = await importFrom(dst.monti, dirSource(root), { dryRun: true });

	// TRF-FIL-8.1
	expect({
		dryRun: result.dryRun,
		foldersCreated: result.counts.foldersCreated,
		entries: result.counts.entries,
		idMap: result.idMap,
	}).toEqual({
		dryRun: true,
		foldersCreated: 1,
		entries: 1,
		idMap: { folders: {}, media: {}, templates: {}, entries: {} },
	});
	// TRF-FIL-8.2
	expect({
		puts: dst.storageServer?.putCount,
		folders: (await dst.db.selectFrom("folders").selectAll().execute()).length,
		media: (await dst.db.selectFrom("media").selectAll().execute()).length,
		loose: (await dst.db.selectFrom("loose_files").selectAll().execute()).length,
		entries: (await dst.monti.entries.list({ collection: "posts", status: "draft" })).total,
		events: listener.mock.calls.length,
	}).toEqual({ puts: 0, folders: 0, media: 0, loose: 0, entries: 0, events: 0 });
});

it("TRF-FIL-9 `transfer()` 플러그인이 등록되지 않은 엔진에서 `dataOf`를 부르면 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false, withPlugin: false });

	const code = await errorCodeOf(Promise.resolve().then(() => dataOf(monti)));

	// TRF-FIL-9.1
	expect(code).toBe("BAD_REQUEST");
});

it("TRF-FIL-10 미디어 바이너리 파일이 빠졌거나 크기가 `media.size`와 다르거나 `maxMediaBytes`를 넘거나 스토리지가 없으면 업로드 전에 거절한다", async () => {
	const withStorage = await openSite({ schema: blogSchema });
	const noStorage = await openSite({ schema: blogSchema, withStorage: false });
	const makeBundle = async (bytes: Uint8Array | null, declaredSize: number) => {
		const id = randomUUID();
		const store = memoryStore();
		const bundle: TransferBundle = {
			version: 1,
			folders: [],
			media: [
				{
					id,
					folder_id: null,
					filename: "f.bin",
					mime_type: "application/octet-stream",
					size: declaredSize,
					width: null,
					height: null,
					file: `media/${id}.bin`,
				},
			],
			templates: [],
			entries: [],
		};
		await jsonFormat.write(bundle, store, { docOptions: {} });
		if (bytes !== null) await store.write(`media/${id}.bin`, bytes);
		return store;
	};
	const missingFile = await makeBundle(null, 4);
	const sizeMismatch = await makeBundle(new Uint8Array(4), 10);
	const overCap = await makeBundle(new Uint8Array(16), 16);
	const validForNoStorage = await makeBundle(new Uint8Array(4), 4);

	const codes = [
		await errorCodeOf(importFrom(withStorage.monti, missingFile)),
		await errorCodeOf(importFrom(withStorage.monti, sizeMismatch)),
		await errorCodeOf(importFrom(withStorage.monti, overCap, { maxMediaBytes: 8 })),
		await errorCodeOf(importFrom(noStorage.monti, validForNoStorage)),
	];

	// TRF-FIL-10.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// TRF-FIL-10.2
	expect({
		puts: withStorage.storageServer?.putCount,
		loose: (await withStorage.db.selectFrom("loose_files").selectAll().execute()).length,
	}).toEqual({ puts: 0, loose: 0 });
});

it("TRF-FIL-11 미디어 업로드가 실패할 때 오류 메시지에 서명된 업로드 URL의 비밀값이나 헤더를 노출하지 않는다", async () => {
	const { monti, storageServer } = await openSite({ schema: blogSchema });
	const id = randomUUID();
	const store = memoryStore();
	await jsonFormat.write(
		{
			version: 1,
			folders: [],
			media: [
				{
					id,
					folder_id: null,
					filename: "up.png",
					mime_type: "image/png",
					size: 2,
					width: null,
					height: null,
					file: `media/${id}.png`,
				},
			],
			templates: [],
			entries: [],
		},
		store,
		{ docOptions: {} },
	);
	await store.write(`media/${id}.png`, new Uint8Array([1, 2]));
	storageServer?.setTicketBuilder((key, _info, base) => ({
		url: `${base}/${key}?X-Amz-Signature=upload-secret-sig`,
		headers: { Authorization: "Bearer header-secret", "content-type": "image/png" },
	}));
	storageServer?.setPutHandler((_req, res) => {
		res.statusCode = 500;
		res.end("boom");
		return true;
	});

	const message = await importFrom(monti, store).then(
		() => "",
		(error: Error) => error.message,
	);

	// TRF-FIL-11.1
	expect(message.includes("500") && message.includes(id)).toBe(true);
	// TRF-FIL-11.2
	expect(message.includes("upload-secret-sig") || message.includes("header-secret")).toBe(false);
});

it("TRF-FIL-12 사용자 정의 `TransferFormat`이 잘못된 번들 구조를 반환하면 DB를 건드리기 전에 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false });
	const brokenFormat: TransferFormat = {
		name: "broken",
		async write() {},
		async read() {
			return {
				version: 1,
				folders: [{ id: "not-a-uuid", scope: "posts", name: "X", parent_id: null }],
			} as unknown as TransferBundle;
		},
	};

	const code = await errorCodeOf(importFrom(monti, memoryStore(), { format: brokenFormat }));

	// TRF-FIL-12.1
	expect(code).toBe("BAD_REQUEST");
	// TRF-FIL-12.2
	expect((await monti.folders.list({ scope: "posts" })).length).toBe(0);
});

it("TRF-FIL-13 `transfer()` 플러그인이 등록되지 않은 엔진에서 `exportTo`와 `importFrom`을 부르면 거절한다", async () => {
	const { monti } = await openSite({ schema: blogSchema, withStorage: false, withPlugin: false });
	const store = memoryStore();

	const codes = [await errorCodeOf(exportTo(monti, store)), await errorCodeOf(importFrom(monti, store))];

	// TRF-FIL-13.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});
