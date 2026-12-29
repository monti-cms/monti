import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dirSource, dirTarget, memoryStore, type TransferBundle, type TransferTarget } from "@monti-cms/transfer";
import { expect, it, onTestFinished } from "vitest";
import {
	bundleOf,
	copyOf,
	entryMeaning,
	entryOf,
	filesOf,
	looseSource,
	PUBLISHED_AT,
	readWith,
	rejectionOf,
	schema,
	textsOf,
} from "../__test__/bundles.ts";
import { block, blocks, deepObject, MEDIA_ID, nested, paragraph, text } from "../__test__/docs.ts";
import { errorCodeOf } from "../__test__/errors.ts";
import { mdxFormat, readMarkdown } from "../index.ts";

const FIELDS = JSON.parse('{ "code": "001", "count": 1, "open": true, "none": null, "constructor": "값" }');

/** 네 가지 발행 상태와 본문 유무가 모두 든 번들. */
function mixedBundle(): TransferBundle {
	const [parent, child] = [randomUUID(), randomUUID()];
	const table = (attrs: object) =>
		block("table", { attrs: { header: true, rows: [[[text("칸", { type: "bold" })]]], ...attrs } });
	return {
		version: 1,
		exportedAt: "2026-12-11T03:00:00.000Z",
		site: { name: "Monti Blog" },
		schema,
		folders: [
			{ id: parent, scope: "posts", name: "위", parent_id: null },
			{ id: child, scope: "posts", name: "아래", parent_id: parent },
		],
		media: [
			{
				id: MEDIA_ID,
				folder_id: null,
				filename: "hero.png",
				mime_type: "image/png",
				size: 4,
				width: 100,
				height: 80,
				file: `media/${MEDIA_ID}.png`,
			},
		],
		templates: [
			{
				id: randomUUID(),
				collection: "posts",
				name: "기본",
				content: { blocks: [paragraph("템플릿", { type: "bold" })] },
			},
		],
		entries: [
			entryOf(
				{
					ko: {
						draft: {
							slug: "changed",
							fields: FIELDS,
							body: { blocks: [paragraph("새 글"), table({ colWidths: [1] })] },
						},
						published: {
							published_at: PUBLISHED_AT,
							copy: {
								slug: "001",
								fields: { ...FIELDS, code: 1, count: "1" },
								body: { blocks: [block("image", { attrs: { mediaId: MEDIA_ID, alt: "그림" } })] },
							},
						},
					},
					en: { draft: copyOf("Same", paragraph("Same")), published: { published_at: PUBLISHED_AT } },
					ja: { draft: copyOf("下書き") },
				},
				{ folder_id: child },
			),
			entryOf({ ko: { draft: { slug: null, fields: { title: null } } } }, { collection: "tags" }),
		],
	};
}

it("MDX-FMT-1 폴더, 미디어, 템플릿, 다국어와 세 발행 상태, 본문 생략·빈 본문·필드 타입이 섞인 번들을 MDX 파일 묶음으로 쓰고 다시 읽으면 그대로 복원된다", async () => {
	const bundle = mixedBundle();
	const store = memoryStore();
	await mdxFormat().write(bundle, store, { docOptions: {} });
	const read = await readWith(store);
	const files = await textsOf(store);
	const manifest = JSON.parse(files["manifest.json"] ?? "");
	const [post, tag] = bundle.entries.map(({ id }) => id);
	const entryFiles = [
		`entries/posts/${post}/draft/en.mdx`,
		`entries/posts/${post}/draft/ja.mdx`,
		`entries/posts/${post}/draft/ko.mdx`,
		`entries/posts/${post}/published/ko.mdx`,
		`entries/tags/${tag}/draft/ko.mdx`,
	];
	// MDX-FMT-1.1
	expect(Object.keys(files).sort()).toEqual(
		[...entryFiles, "folders.json", "manifest.json", "media.json", "templates.json"].sort(),
	);
	// MDX-FMT-1.1
	expect([
		manifest.version,
		manifest.format,
		manifest.entryFiles.map(({ file }: { file: string }) => file).sort(),
	]).toEqual([1, "mdx", [...entryFiles].sort()]);
	const publishedAtOf = (file: string) => readMarkdown(files[file] ?? "").frontmatter.publishedAt;
	// MDX-FMT-1.2
	expect(entryFiles.map(publishedAtOf)).toEqual([PUBLISHED_AT, undefined, PUBLISHED_AT, PUBLISHED_AT, undefined]);
	const withoutBodies = ({ entries, ...rest }: TransferBundle) =>
		JSON.parse(JSON.stringify({ ...rest, entries }, (key, value) => (key === "body" ? undefined : value)));
	// MDX-FMT-1.3
	expect(withoutBodies(read)).toEqual(withoutBodies(bundle));
	const draft = bundle.entries[0]?.locales.ko?.draft.body?.blocks[1];
	delete draft?.attrs?.colWidths;
	// MDX-FMT-1.4
	expect(read.entries.map(entryMeaning)).toStrictEqual(bundle.entries.map(entryMeaning));
});

it("MDX-FMT-3 대소문자만 다른 컬렉션과 마침표가 든 언어(`ko.published` vs `ko` 발행본)도 실제 디스크 디렉터리에서 경로 충돌 없이 왕복한다", async () => {
	const dir = mkdtempSync(path.join(tmpdir(), "monti-mdx-"));
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
	const id = randomUUID();
	const draftOnly = (title: string, collection: string) =>
		entryOf({ ko: { draft: copyOf(title, paragraph(title)) } }, { id, collection });
	const bundle = bundleOf(
		draftOnly("큰 글자", "Posts"),
		draftOnly("가운데 큰 글자", "poSts"),
		draftOnly("특수 문자", "글/../모음 *"),
		entryOf(
			{
				ko: {
					draft: copyOf("작업본", paragraph("작업본")),
					published: { published_at: PUBLISHED_AT, copy: copyOf("발행본", paragraph("발행본")) },
				},
				"ko.published": { draft: copyOf("마침표", paragraph("마침표")) },
			},
			{ id },
		),
	);
	await mdxFormat().write(bundle, dirTarget(dir), { docOptions: {} });
	const listed = (await dirSource(dir).list()).filter((file) => file.endsWith(".mdx"));
	const read = await readWith(dirSource(dir));
	// MDX-FMT-3.1
	expect([listed.length, new Set(listed.map((file) => file.toLowerCase())).size]).toEqual([6, 6]);
	// MDX-FMT-3.2
	expect(read.entries.map(entryMeaning)).toEqual(bundle.entries.map(entryMeaning));
});

it("MDX-FMT-6 같은 저장소에 글을 뺀 번들을 다시 내보내면 이전 잔여 `.mdx` 파일이 있더라도 새 번들의 글만 읽힌다", async () => {
	const store = memoryStore();
	const [removed, left] = ["뺄 글", "남길 글"].map((title) => entryOf({ ko: { draft: copyOf(title) } }));
	if (!removed || !left) throw new Error("글을 준비하지 못했다");
	await mdxFormat().write(bundleOf(removed, left), store, { docOptions: {} });
	await mdxFormat().write(bundleOf(left), store, { docOptions: {} });
	const { entries } = await readWith(store);
	const remaining = (await store.list()).filter((file) => file.endsWith(".mdx"));
	// MDX-FMT-6.1
	expect([entries.map(({ id }) => id), remaining.length]).toEqual([[left.id], 2]);
});

it("MDX-FMT-4 내보내기 도중 쓰기가 실패하면 미완료 매니페스트가 남아 불완전한 번들을 읽지 못하게 막는다", async () => {
	const store = memoryStore();
	const bundle = bundleOf(entryOf({ ko: { draft: copyOf("글") } }));
	await mdxFormat().write(bundle, store, { docOptions: {} });
	let writes = 0;
	const failing: TransferTarget = {
		write: async (file, data) => {
			writes += 1;
			if (writes === 3) throw new Error("디스크가 가득 찼다");
			await store.write(file, data);
		},
	};
	// MDX-FMT-4.1
	await expect(mdxFormat().write(bundle, failing, { docOptions: {} })).rejects.toThrow("디스크가 가득 찼다");
	// MDX-FMT-4.2
	await expect(readWith(store)).rejects.toThrow(
		expect.objectContaining({ code: "BAD_REQUEST", message: "내보내기가 끝나지 않은 번들이다" }),
	);
});

type Files = Record<string, string>;
type Manifest = { version: number; format: string; entryFiles: Record<string, string>[] };

const SECRET = "secret-bundle-val";

const ROW = `"id": "${MEDIA_ID}", "name": "이름"`;
const FOLDER = `${ROW}, "scope": "posts", "parent_id": null`;

/** 글 하나(`ko` 작업본 · 발행본, `en` 작업본)를 쓴 저장소의 파일들과, 그 일부를 망가뜨린 저장소들. */
async function brokenStores() {
	const entry = entryOf({
		ko: { draft: copyOf("글", paragraph("본문")), published: { published_at: PUBLISHED_AT, copy: copyOf("옛 글") } },
		en: { draft: copyOf("Post") },
	});
	const files = await filesOf(bundleOf(entry));
	const base = `entries/posts/${entry.id}`;
	const draft = `${base}/draft/ko.mdx`;
	const published = `${base}/published/ko.mdx`;
	const change = (file: string, from: string, to: string): Files => {
		if (!files[file]?.includes(from)) throw new Error(`${file}에 ${from}이 없다`);
		return { ...files, [file]: files[file].replace(from, to) };
	};
	/** 본문이 없는 글로 고친 파일. */
	const noBody = (file: string): Files => ({
		...files,
		[file]: change(file, "hasBody: true", "hasBody: false")[file]?.replace("\n본문\n", "") ?? "",
	});
	const withManifest = (edit: (manifest: Manifest) => void): Files => {
		const manifest: Manifest = JSON.parse(files["manifest.json"] ?? "");
		edit(manifest);
		return { ...files, "manifest.json": JSON.stringify(manifest) };
	};
	const withRef = (ref: Record<string, string>, extra: Files = {}): Files => ({
		...withManifest(({ entryFiles }) => Object.assign(entryFiles[0] ?? {}, ref)),
		...extra,
	});
	const without = (file: string): Files => Object.fromEntries(Object.entries(files).filter(([name]) => name !== file));
	const moved = (file: string) => withRef({ file }, { [file]: files[draft] ?? "" });
	const [json, yaml] = [JSON.stringify(deepObject(65)), JSON.stringify(deepObject(62))];
	const upperCase = draft.replace("ko.mdx", "KO.mdx");
	/** 대소문자만 다른 두 경로에 저마다 올바른 글이 있다. */
	const sameCase = {
		...withManifest(({ entryFiles }) => entryFiles.push({ ...entryFiles[0], locale: "ja", file: upperCase })),
		[upperCase]: files[draft]?.replace('locale: "ko"', 'locale: "ja"') ?? "",
	};
	const broken = [
		{ ...files, "folders.json": `[{ "name": "${SECRET}" ` },
		change(draft, "title:", `title: "${SECRET}\n  - [`),
	];
	return {
		files,
		broken,
		refused: [
			// ① 경로
			withRef({ file: "../escape.mdx" }),
			moved("../escape.mdx"),
			moved("entries/../posts/draft/ko.mdx"),
			moved("entries/posts/./draft/ko.mdx"),
			moved(`다른/${draft}`),
			moved(`${draft}.txt`),
			moved(`entries/posts/${entry.id}/ko.mdx`),
			// ② 형식 · 버전
			withManifest((manifest) => Object.assign(manifest, { format: "json" })),
			withManifest((manifest) => Object.assign(manifest, { version: 2 })),
			// ③ 중복
			{
				...withManifest(({ entryFiles }) => entryFiles.push({ ...entryFiles[0], file: `${base}/draft/ko2.mdx` })),
				[`${base}/draft/ko2.mdx`]: files[draft] ?? "",
			},
			withManifest(({ entryFiles }) => entryFiles.push({ ...entryFiles[0], locale: "ja" })),
			sameCase,
			// ④ 누락
			without("folders.json"),
			without(draft),
			// ⑤ 매니페스트와 프런트매터의 차이
			withRef({ entryId: randomUUID() }),
			withRef({ locale: "ja" }),
			change(draft, 'state: "draft"', 'state: "published"'),
			// ⑥ 번들의 일관성
			withManifest((manifest) => {
				manifest.entryFiles = manifest.entryFiles.filter(({ locale }) => locale !== "ko");
			}),
			withManifest((manifest) => {
				manifest.entryFiles = manifest.entryFiles.filter(({ file }) => file !== draft);
			}),
			{ ...noBody(published), [draft]: change(draft, "hasBody: true", "hasBody: false")[draft] ?? "" },
			noBody(draft),
			change(published, `publishedAt: "${PUBLISHED_AT}"`, 'publishedAt: "2026-12-11T01:00:00.000Z"'),
			change(`${base}/draft/en.mdx`, "folderId: null", `folderId: "${randomUUID()}"`),
			change(`${base}/draft/en.mdx`, 'sourceLocale: "ko"', 'sourceLocale: "en"'),
			// ⑦ 손상된 파일
			...broken,
			// ⑧ 깊이
			{ ...files, "templates.json": `[{ ${ROW}, "collection": "posts", "content": ${json} }]` },
			change(draft, 'title: "글"', `title: { a: { a: { a: ${yaml} } } }`),
			// ⑨ `__proto__`와 NUL
			change(draft, "title:", "__proto__:"),
			{ ...files, "folders.json": `[{ ${FOLDER}, "__proto__": 1 }]` },
			change(draft, 'title: "글"', 'title: "\\u0000"'),
			{ ...files, "folders.json": `[{ ${FOLDER}, "extra": "\\u0000" }]` },
		],
	};
}

it("MDX-FMT-5 경로 탈출, 잘못된 형식·버전, 중복 항목, 필수 파일 누락, 매니페스트·프런트매터 불일치, 번들 일관성 위반, 손상된 JSON·YAML, 64단계 초과 깊이, `__proto__`·디코딩 NUL이 있는 번들은 읽기를 거절한다", async () => {
	const before = Reflect.ownKeys(Object.prototype);
	const { files, broken, refused } = await brokenStores();
	const codes = await Promise.all(refused.map((store) => rejectionOf(readWith(looseSource(store)))));
	const messages = await Promise.all(broken.map((store) => readWith(looseSource(store)).then(() => "", String)));
	// MDX-FMT-5.1
	expect(await rejectionOf(readWith(looseSource(files)))).toBe("거절하지 않음");
	// MDX-FMT-5.1
	expect(codes).toEqual(refused.map(() => "BAD_REQUEST"));
	// MDX-FMT-5.2
	expect(messages.map((message) => [message === "", message.includes(SECRET)])).toEqual([
		[false, false],
		[false, false],
	]);
	// MDX-FMT-5.3
	expect(Reflect.ownKeys(Object.prototype)).toEqual(before);
});

it("MDX-FMT-7 `maxBytes`를 넘는 파일, 비정상 `maxBytes`·`syntax` 옵션, 다시 읽을 수 없는 NUL·`__proto__`·깊이 초과 번들 쓰기는 저장소에 쓰기 전에 거절한다", async () => {
	const small = { "manifest.json": '{ "version": 1, "format": "mdx", "entryFiles": [] }', "folders.json": "[]" };
	const empty = { ...small, "media.json": "[]", "templates.json": "[]" };
	const folders = [1, 2, 3].map((name) => ({ id: randomUUID(), scope: "posts", name: `${name}`, parent_id: null }));
	const entry = entryOf({ ko: { draft: copyOf("글", paragraph("가".repeat(200))) } });
	const files = await filesOf(bundleOf(entry));
	const file = `entries/posts/${entry.id}/draft/ko.mdx`;
	const ref = { collection: "posts", entryId: entry.id, locale: "ko", state: "draft", file };
	const stores = [
		{ ...empty, "folders.json": JSON.stringify(folders) },
		{
			...empty,
			"manifest.json": JSON.stringify({ version: 1, format: "mdx", entryFiles: [ref] }),
			[file]: files[file] ?? "",
		},
	];
	const limited = (store: Files) => rejectionOf(readWith(looseSource(store), mdxFormat({ maxBytes: 256 })));
	const deepAttribute = (depth: number) =>
		copyOf("글", block("callout", { attrs: { data: deepObject(depth) }, children: [] }));
	const withMedia = (size: number, width: number, height: number): TransferBundle => ({
		...bundleOf(),
		media: [{ id: MEDIA_ID, folder_id: null, filename: "a.png", mime_type: "image/png", size, width, height }],
	});
	const maxInteger = 2_147_483_647;
	const unwritable = [
		copyOf("글", block("callout", { attrs: { tone: "a\0b" }, children: [] })),
		{ slug: null, fields: JSON.parse('{ "__proto__": 1 }') },
		{ slug: null, fields: deepObject(65) },
		{ slug: null, fields: {}, body: nested(34) },
		// 파일마다는 읽히지만 합친 번들이 64단계를 넘는다.
		deepAttribute(57),
	]
		.map((draft) => bundleOf(entryOf({ ko: { draft } })))
		.concat(withMedia(maxInteger + 1, 1, 1), withMedia(1, maxInteger + 1, 1), withMedia(1, 1, maxInteger + 1));
	const targets = unwritable.map(() => memoryStore());
	const writes = unwritable.map((bundle, index) =>
		rejectionOf(mdxFormat().write(bundle, targets[index] ?? memoryStore(), { docOptions: { blocks } })),
	);
	// MDX-FMT-7.1
	expect([await limited(empty), ...(await Promise.all(stores.map(limited)))]).toEqual([
		"거절하지 않음",
		"BAD_REQUEST",
		"BAD_REQUEST",
	]);
	// MDX-FMT-7.1
	expect([
		errorCodeOf(() => mdxFormat({ maxBytes: 0 })),
		errorCodeOf(() => mdxFormat({ syntax: "yaml" as "jsx" })),
	]).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	const atLimit = [
		bundleOf(entryOf({ ko: { draft: deepAttribute(56) } })),
		withMedia(maxInteger, maxInteger, maxInteger),
	].map((bundle) => rejectionOf(mdxFormat().write(bundle, memoryStore(), { docOptions: { blocks } })));
	// MDX-FMT-7.1
	expect(await Promise.all(writes)).toEqual(unwritable.map(() => "BAD_REQUEST"));
	// MDX-FMT-7.1
	expect(await Promise.all(atLimit)).toEqual(["거절하지 않음", "거절하지 않음"]);
	// MDX-FMT-7.2
	expect(await Promise.all(targets.map((target) => target.list()))).toEqual(unwritable.map(() => []));
});
