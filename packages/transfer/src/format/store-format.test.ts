import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Schema } from "@monti-cms/core";
import { afterEach, expect, it } from "vitest";
import { dirSource, dirTarget } from "../store/dir";
import { memoryStore } from "../store/memory";
import type { TransferBundle } from "../types";
import { jsonFormat } from "./json";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-transfer-test-"));
	tempDirs.push(dir);
	return dir;
}

afterEach(async () => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir !== undefined) await rm(dir, { recursive: true, force: true });
	}
});

const sampleSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: { body: true, fields: { title: { type: "text" } } },
	},
};

function sampleBundle(): TransferBundle {
	const folderId = randomUUID();
	const mediaId = randomUUID();
	const templateId = randomUUID();
	const draftEntryId = randomUUID();
	const changedEntryId = randomUUID();
	return {
		version: 1,
		exportedAt: "2026-12-11T03:00:00.000Z",
		site: { name: "Monti Blog" },
		schema: sampleSchema,
		folders: [{ id: folderId, scope: "posts", name: "News", parent_id: null }],
		media: [
			{
				id: mediaId,
				folder_id: null,
				filename: "hero.png",
				mime_type: "image/png",
				size: 4,
				width: 100,
				height: 80,
				file: `media/${mediaId}.png`,
			},
		],
		templates: [
			{
				id: templateId,
				collection: "posts",
				name: "기본",
				content: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "템플릿" }] }] },
			},
		],
		entries: [
			{
				id: draftEntryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: folderId,
				locales: {
					ko: { draft: { slug: "draft-only", fields: { title: "초안" } } },
				},
			},
			{
				id: changedEntryId,
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: { slug: "live-post", fields: { title: "수정 중" } },
						published: {
							published_at: "2026-12-10T01:00:00.000Z",
							copy: { slug: "live-post", fields: { title: "발행됨" } },
						},
					},
					en: {
						draft: { slug: "live-post-en", fields: { title: "Published" } },
						published: { published_at: "2026-12-10T02:00:00.000Z" },
					},
				},
			},
		],
	};
}

function errorCodeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code?: string }) => error.code ?? "UNKNOWN",
	);
}

it("TRF-STR-1 메모리 저장소에 문자열과 바이너리 파일을 쓰고 사전순 목록과 내용으로 되돌려 받는다", async () => {
	const store = memoryStore({ "manifest.json": '{"v":1}' });
	const binary = new Uint8Array([1, 2, 3, 255]);
	await store.write("entries/posts.json", '[{"id":"1"}]');
	await store.write("media/sample.bin", binary);

	const listed = await store.list();
	const textBytes = await store.read("entries/posts.json");
	const binBytes = await store.read("media/sample.bin");
	const missing = await store.read("does/not/exist.json");

	// TRF-STR-1.1
	expect(listed).toEqual(["entries/posts.json", "manifest.json", "media/sample.bin"]);
	// TRF-STR-1.2
	expect(new TextDecoder().decode(textBytes ?? undefined)).toBe('[{"id":"1"}]');
	// TRF-STR-1.3
	expect(binBytes).toEqual(binary);
	// TRF-STR-1.4
	expect(missing).toBeNull();
});

it("TRF-STR-2 디렉터리 저장소가 중첩 폴더를 자동으로 만들어 파일을 쓰고 사전순 목록과 내용을 읽는다", async () => {
	const root = await makeTempDir();
	const target = dirTarget(root);
	const source = dirSource(root);
	const photo = new Uint8Array([137, 80, 78, 71]);
	await target.write("entries/posts.json", "[]");
	await target.write("media/photo.png", photo);

	const listed = await source.list();
	const text = await source.read("entries/posts.json");
	const bin = await source.read("media/photo.png");
	const missing = await source.read("missing.json");

	// TRF-STR-2.1
	expect(listed).toEqual(["entries/posts.json", "media/photo.png"]);
	// TRF-STR-2.2
	expect({ text: new TextDecoder().decode(text ?? undefined), bin }).toEqual({ text: "[]", bin: photo });
	// TRF-STR-2.3
	expect(missing).toBeNull();
});

it("TRF-STR-3 상위 폴더 이동이나 절대 경로, 역슬래시, 빈 세그먼트가 섞인 경로는 저장소 쓰기와 읽기를 거절한다", async () => {
	const root = await makeTempDir();
	const mem = memoryStore();
	const target = dirTarget(root);
	const source = dirSource(root);
	const badPaths = ["", "/etc/passwd", "../secret", "a/../b", "./a", "a//b", "a/", "a\\b", "a\0b"];

	const codes: Array<string | null> = [];
	for (const bad of badPaths) {
		codes.push(
			await errorCodeOf(mem.write(bad, "x")),
			await errorCodeOf(mem.read(bad)),
			await errorCodeOf(target.write(bad, "x")),
			await errorCodeOf(source.read(bad)),
		);
	}

	// TRF-STR-3.1
	expect(codes.every((code) => code === "BAD_REQUEST")).toBe(true);
	// TRF-STR-3.2
	expect(await readdir(root)).toEqual([]);
});

it("TRF-STR-4 기준 디렉터리 밖을 가리키는 심볼릭 링크가 있으면 디렉터리 목록 조회를 거절한다", async () => {
	const outside = await makeTempDir();
	const root = await makeTempDir();
	await writeFile(path.join(outside, "secret.txt"), "top-secret");
	await symlink(outside, path.join(root, "escape"));

	const code = await errorCodeOf(dirSource(root).list());

	// TRF-STR-4.1
	expect(code).toBe("BAD_REQUEST");
});

it("TRF-STR-5 기준 디렉터리 밖을 가리키는 심볼릭 링크를 통한 파일 읽기를 거절한다", async () => {
	const outside = await makeTempDir();
	const root = await makeTempDir();
	const secretFile = path.join(outside, "secret.txt");
	await writeFile(secretFile, "top-secret");
	await symlink(secretFile, path.join(root, "escape.txt"));

	const code = await errorCodeOf(dirSource(root).read("escape.txt"));

	// TRF-STR-5.1
	expect(code).toBe("BAD_REQUEST");
});

it("TRF-STR-6 기준 디렉터리 밖을 가리키는 심볼릭 링크 아래로의 파일 쓰기를 거절한다", async () => {
	const outside = await makeTempDir();
	const root = await makeTempDir();
	await symlink(outside, path.join(root, "link"));

	const code = await errorCodeOf(dirTarget(root).write("link/pwn.txt", "x"));

	// TRF-STR-6.1
	expect(code).toBe("BAD_REQUEST");
	// TRF-STR-6.2
	expect(await readdir(outside)).toEqual([]);
});

it("TRF-STR-7 파일 크기가 `maxBytes` 상한을 넘거나 상한 값이 양의 정수가 아니면 읽기를 거절한다", async () => {
	const root = await makeTempDir();
	const payload = new Uint8Array(16).fill(7);
	const mem = memoryStore({ "blob.bin": payload });
	await dirTarget(root).write("blob.bin", payload);
	const disk = dirSource(root);

	const overCodes = [
		await errorCodeOf(mem.read("blob.bin", { maxBytes: 8 })),
		await errorCodeOf(disk.read("blob.bin", { maxBytes: 8 })),
	];
	const exactOk = [
		(await mem.read("blob.bin", { maxBytes: 16 }))?.byteLength,
		(await disk.read("blob.bin", { maxBytes: 16 }))?.byteLength,
	];
	const zeroCodes = [
		await errorCodeOf(mem.read("blob.bin", { maxBytes: 0 })),
		await errorCodeOf(disk.read("blob.bin", { maxBytes: 0 })),
		await errorCodeOf(mem.read("blob.bin", { maxBytes: 1.5 })),
		await errorCodeOf(disk.read("blob.bin", { maxBytes: 2_147_483_648 })),
	];

	// TRF-STR-7.1
	expect({ overCodes, exactOk }).toEqual({ overCodes: ["BAD_REQUEST", "BAD_REQUEST"], exactOk: [16, 16] });
	// TRF-STR-7.2
	expect(zeroCodes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("TRF-STR-8 메모리 저장소에 쓴 버퍼나 읽어 간 버퍼를 바깥에서 고쳐도 저장소 안의 바이트는 바뀌지 않는다", async () => {
	const original = new Uint8Array([10, 20, 30]);
	const store = memoryStore();
	await store.write("data.bin", original);
	original[0] = 99;
	const firstRead = await store.read("data.bin");
	if (firstRead !== null) firstRead[0] = 88;

	const secondRead = await store.read("data.bin");

	// TRF-STR-8.1
	expect(secondRead).toEqual(new Uint8Array([10, 20, 30]));
});

it("TRF-JSN-1 폴더, 미디어, 템플릿, 다국어·발행 상태가 섞인 번들을 JSON 파일 묶음으로 쓰고 다시 읽으면 그대로 복원된다", async () => {
	const bundle = sampleBundle();
	const store = memoryStore();

	await jsonFormat.write(bundle, store, { docOptions: {} });
	const restored = await jsonFormat.read(store, { schema: sampleSchema, docOptions: {} });
	const files = await store.list();
	const manifest = JSON.parse(new TextDecoder().decode((await store.read("manifest.json")) ?? undefined)) as Record<
		string,
		unknown
	>;

	// TRF-JSN-1.1
	expect(files).toEqual(["entries/posts.json", "folders.json", "manifest.json", "media.json", "templates.json"]);
	// TRF-JSN-1.2
	expect(manifest).toMatchObject({
		version: 1,
		format: "json",
		entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
	});
	// TRF-JSN-1.3
	expect({
		...restored,
		entries: [...restored.entries].sort((a, b) => a.id.localeCompare(b.id)),
	}).toEqual({
		...bundle,
		entries: [...bundle.entries].sort((a, b) => a.id.localeCompare(b.id)),
	});
});

it("TRF-JSN-2 글이 하나도 없는 번들은 글 파일 없이 기록하고 다시 읽어도 빈 글 목록으로 복원된다", async () => {
	const empty: TransferBundle = { version: 1, folders: [], media: [], templates: [], entries: [] };
	const store = memoryStore();

	await jsonFormat.write(empty, store, { docOptions: {} });
	const restored = await jsonFormat.read(store, { schema: sampleSchema, docOptions: {} });
	const manifest = JSON.parse(new TextDecoder().decode((await store.read("manifest.json")) ?? undefined)) as {
		entryFiles: unknown[];
	};

	// TRF-JSN-2.1
	expect({ files: await store.list(), entryFiles: manifest.entryFiles }).toEqual({
		files: ["folders.json", "manifest.json", "media.json", "templates.json"],
		entryFiles: [],
	});
	// TRF-JSN-2.2
	expect(restored).toEqual(empty);
});

it("TRF-JSN-3 이미 다른 번들이 들어 있는 디렉터리에 다시 내보내도 이전 글 파일이 섞여 읽히지 않는다", async () => {
	const root = await makeTempDir();
	const target = dirTarget(root);
	const first: TransferBundle = {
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
				locales: { ko: { draft: { slug: "p1", fields: {} } } },
			},
			{
				id: randomUUID(),
				collection: "authors",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "a1", fields: {} } } },
			},
		],
	};
	const second: TransferBundle = {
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
				locales: { ko: { draft: { slug: "p2", fields: {} } } },
			},
		],
	};
	await jsonFormat.write(first, target, { docOptions: {} });
	await jsonFormat.write(second, target, { docOptions: {} });

	const restored = await jsonFormat.read(dirSource(root), { schema: sampleSchema, docOptions: {} });

	// TRF-JSN-3.1
	expect(
		restored.entries.map((entry) => ({ collection: entry.collection, slug: entry.locales.ko.draft.slug })),
	).toEqual([{ collection: "posts", slug: "p2" }]);
});

it("TRF-JSN-4 이름에 슬래시나 대소문자 차이, 해시 문자열과 같은 이름이 섞인 컬렉션도 충돌 없는 파일로 쓰고 다시 읽으면 원래 컬렉션 이름으로 복원된다", async () => {
	const root = await makeTempDir();
	const hashName = createHash("sha256").update("blog/posts").digest("hex").slice(0, 32);
	const collections = ["blog/posts", "Posts", "posts", hashName];
	const bundle: TransferBundle = {
		version: 1,
		folders: [],
		media: [],
		templates: [],
		entries: collections.map((collection) => ({
			id: randomUUID(),
			collection,
			source_locale: "ko",
			folder_id: null,
			locales: { ko: { draft: { slug: "item", fields: {} } } },
		})),
	};

	await jsonFormat.write(bundle, dirTarget(root), { docOptions: {} });
	const source = dirSource(root);
	const restored = await jsonFormat.read(source, { schema: sampleSchema, docOptions: {} });
	const manifest = JSON.parse(new TextDecoder().decode((await source.read("manifest.json")) ?? undefined)) as {
		entryFiles: Array<{ collection: string; file: string }>;
	};

	// TRF-JSN-4.1
	expect(new Set(manifest.entryFiles.map((ref) => ref.file)).size).toBe(4);
	// TRF-JSN-4.2
	expect(restored.entries.map((entry) => entry.collection).sort()).toEqual([...collections].sort());
});

it("TRF-JSN-5 필수 메타데이터 파일 네 개 중 하나라도 빠져 있으면 읽기를 거절한다", async () => {
	const base = memoryStore();
	await jsonFormat.write({ version: 1, folders: [], media: [], templates: [], entries: [] }, base, { docOptions: {} });
	const required = ["manifest.json", "folders.json", "media.json", "templates.json"];
	const codes: Array<string | null> = [];
	for (const omitted of required) {
		const copy = memoryStore();
		for (const file of required) {
			if (file === omitted) continue;
			const bytes = await base.read(file);
			if (bytes !== null) await copy.write(file, bytes);
		}
		codes.push(await errorCodeOf(jsonFormat.read(copy, { schema: sampleSchema, docOptions: {} })));
	}

	// TRF-JSN-5.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("TRF-JSN-6 깨진 JSON이나 지원하지 않는 번들 버전·형식 이름이면 읽기를 거절한다", async () => {
	const make = (manifest: string) =>
		memoryStore({ "manifest.json": manifest, "folders.json": "[]", "media.json": "[]", "templates.json": "[]" });
	const stores = [
		make("{not-json"),
		make(JSON.stringify({ version: 2, format: "json", entryFiles: [] })),
		make(JSON.stringify({ version: 1, format: "mdx", entryFiles: [] })),
	];

	const codes = await Promise.all(
		stores.map((store) => errorCodeOf(jsonFormat.read(store, { schema: sampleSchema, docOptions: {} }))),
	);

	// TRF-JSN-6.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("TRF-JSN-7 `manifest.json`의 글 파일 목록과 실제 파일 위치·안의 컬렉션 이름이 어긋나면 거절한다", async () => {
	const entry = {
		id: randomUUID(),
		collection: "authors",
		source_locale: "ko",
		folder_id: null,
		locales: { ko: { draft: { slug: "a", fields: {} } } },
	};
	const outsideEntries = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
		"posts.json": "[]",
	});
	const missingEntryFile = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
	});
	const wrongCollection = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
		"entries/posts.json": JSON.stringify([entry]),
	});

	const codes = await Promise.all(
		[outsideEntries, missingEntryFile, wrongCollection].map((store) =>
			errorCodeOf(jsonFormat.read(store, { schema: sampleSchema, docOptions: {} })),
		),
	);

	// TRF-JSN-7.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("TRF-JSN-8 번들 JSON 문자열에 NUL 문자가 들어 있으면 거절한다", async () => {
	const store = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
		"entries/posts.json": JSON.stringify([
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { ko: { draft: { slug: "p", fields: { title: "bad\u0000text" } } } },
			},
		]),
	});

	const code = await errorCodeOf(jsonFormat.read(store, { schema: sampleSchema, docOptions: {} }));

	// TRF-JSN-8.1
	expect(code).toBe("BAD_REQUEST");
});

it("TRF-JSN-9 원문 언어가 언어 목록에 없거나 변경본에서 발행본에만 본문이 있고 작업본에 본문이 없으면 거절한다", async () => {
	const missingSource = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
		"entries/posts.json": JSON.stringify([
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: { en: { draft: { slug: "p", fields: {} } } },
			},
		]),
	});
	const publishedOnlyBody = memoryStore({
		"manifest.json": JSON.stringify({
			version: 1,
			format: "json",
			entryFiles: [{ collection: "posts", file: "entries/posts.json" }],
		}),
		"folders.json": "[]",
		"media.json": "[]",
		"templates.json": "[]",
		"entries/posts.json": JSON.stringify([
			{
				id: randomUUID(),
				collection: "posts",
				source_locale: "ko",
				folder_id: null,
				locales: {
					ko: {
						draft: { slug: "p", fields: {} },
						published: {
							published_at: "2026-12-10T00:00:00.000Z",
							copy: { slug: "p", fields: {}, body: { blocks: [] } },
						},
					},
				},
			},
		]),
	});

	const codes = await Promise.all(
		[missingSource, publishedOnlyBody].map((store) =>
			errorCodeOf(jsonFormat.read(store, { schema: sampleSchema, docOptions: {} })),
		),
	);

	// TRF-JSN-9.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});
