import { afterEach, describe, expect, it, vi } from "vitest";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { AdminClientError } from "./client.ts";
import { createMemoryClient } from "./memory-client.ts";

const posts = () => fixturesOf("default").entries.filter((entry) => entry.collection === "posts");

/** 기본 시나리오에서 고른 글 하나. */
function aPost(index = 0) {
	const entry = posts()[index];
	if (entry === undefined) throw new Error("기본 시나리오에 글이 있어야 한다");
	return entry;
}

/** 실패한 호출이 던진 오류의 코드. 성공했으면 코드가 아닌 `"성공"`이라 `expect`가 틀린다. */
async function codeOf(call: Promise<unknown>): Promise<string> {
	try {
		await call;
	} catch (error) {
		if (error instanceof AdminClientError) return error.code;
		throw error;
	}
	return "성공";
}

afterEach(() => {
	vi.useRealTimers();
});

describe("시나리오 복사본", () => {
	it("클라이언트마다 시나리오를 따로 복사해 쥐고 원본은 고치지 않는다", async () => {
		const original = structuredClone(fixturesOf("default"));
		const a = createMemoryClient();
		const b = createMemoryClient();
		await a.config.update({ name: "바꾼 이름" });
		await a.entries.update({ id: aPost().id, fields: { title: "바꾼 제목" } });
		expect((await a.config.get({})).name).toBe("바꾼 이름");
		expect((await b.config.get({})).name).toBe(original.siteName);
		expect((await b.entries.get({ id: aPost().id })).fields.title).toBe(aPost().fields.title);
		expect(fixturesOf("default")).toEqual(original);
	});

	it("고른 시나리오의 데이터로 시작한다", async () => {
		const empty = createMemoryClient({ scenario: "empty" });
		expect((await empty.entries.list()).total).toBe(fixturesOf("empty").entries.length);
	});

	it("바뀔 때만 구독자에게 알리고, 그 사이의 스냅샷은 같은 값이다", async () => {
		const client = createMemoryClient();
		const listener = vi.fn();
		const unsubscribe = client.subscribe(listener);
		const before = client.getSnapshot();
		await client.entries.list();
		expect(client.getSnapshot()).toBe(before);
		expect(listener).not.toHaveBeenCalled();
		await client.keys.create({ service: "openai", name: "새 키", secret: "sk-1234" });
		expect(listener).toHaveBeenCalledTimes(1);
		expect(client.getSnapshot()).not.toBe(before);
		unsubscribe();
		client.updateSnapshot((prev) => ({ ...prev, siteName: "다리로 바꿈" }));
		expect(listener).toHaveBeenCalledTimes(1);
		expect((await client.config.get({})).name).toBe("다리로 바꿈");
	});
});

describe("응답 지연과 일부러 낸 오류", () => {
	it("delayMs만큼 지난 뒤에 답한다", async () => {
		vi.useFakeTimers();
		const client = createMemoryClient({ delayMs: 300 });
		const done = vi.fn();
		const call = client.config.get({}).then(done);
		await vi.advanceTimersByTimeAsync(299);
		expect(done).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await call;
		expect(done).toHaveBeenCalledWith({ name: fixturesOf("default").siteName });
	});

	it("failOn에 고른 작업은 그 코드의 오류로 실패하고 상태를 바꾸지 않는다", async () => {
		const client = createMemoryClient({ failOn: { "entries.update": "CONFLICT", "trash.list": "INTERNAL_ERROR" } });
		const before = client.getSnapshot();
		expect(await codeOf(client.entries.update({ id: aPost().id, fields: { title: "x" } }))).toBe("CONFLICT");
		expect(await codeOf(client.trash.list({}))).toBe("INTERNAL_ERROR");
		expect(client.getSnapshot()).toBe(before);
		expect((await client.entries.get({ id: aPost().id })).id).toBe(aPost().id);
	});

	it("failOn에 오류 객체를 주면 그 오류를 그대로 던진다", async () => {
		const error = new AdminClientError("BAD_REQUEST", "필수 필드가 비었다", { path: "fields.title" });
		const client = createMemoryClient({ failOn: { "entries.publish": error } });
		await expect(client.entries.publish({ id: aPost().id })).rejects.toBe(error);
	});

	it("failOn에 함수를 주면 입력과 호출 순서에 따라 선택적으로 실패한다", async () => {
		let calls = 0;
		const client = createMemoryClient({
			failOn: {
				"entries.list": () => {
					calls += 1;
					return calls === 1 ? "INTERNAL_ERROR" : undefined;
				},
			},
		});
		expect(await codeOf(client.entries.list({ collection: "posts", draft: true }))).toBe("INTERNAL_ERROR");
		expect((await client.entries.list({ collection: "posts", draft: true })).total).toBe(posts().length);
	});

	it("없는 id는 NOT_FOUND로 실패한다", async () => {
		const client = createMemoryClient();
		expect(await codeOf(client.entries.get({ id: "없음" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.media.get({ id: "없음" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.trash.restore({ id: "없음" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.keys.delete({ id: "없음" }))).toBe("NOT_FOUND");
	});
});

describe("글", () => {
	it("만든 글은 목록 맨 앞과 단건 읽기에 보이고, 원문 언어의 초안이다", async () => {
		const client = createMemoryClient();
		const created = await client.entries.create({ collection: "posts", locale: "ko", fields: { title: "새 글" } });
		expect(created).toMatchObject({ source_locale: "ko", locales: { ko: "draft" }, folder_id: null, slug: null });
		expect((await client.entries.list({ collection: "posts", draft: true })).items[0]?.id).toBe(created.id);
		expect(await client.entries.get({ id: created.id })).toEqual(created);
	});

	it("목록은 조건으로 거르고 페이지로 자르며 전체 수를 함께 준다", async () => {
		const client = createMemoryClient();
		const page = await client.entries.list({ collection: "posts", draft: true, limit: 2, offset: 1 });
		expect(page.total).toBe(posts().length);
		expect(page.items.map((entry) => entry.id)).toEqual(
			posts()
				.slice(1, 3)
				.map((entry) => entry.id),
		);
		const published = await client.entries.list({ collection: "posts", draft: true, publication: ["published"] });
		expect(published.items.every((entry) => entry.locales[entry.source_locale] === "published")).toBe(true);
	});

	it("`draft: true`가 없으면 core처럼 발행본이 있는 글만 센다", async () => {
		const client = createMemoryClient();
		const withPublished = posts().filter((entry) =>
			["published", "changed"].includes(entry.locales[entry.source_locale] ?? "draft"),
		);
		expect(withPublished.length).toBeLessThan(posts().length);
		expect((await client.entries.list({ collection: "posts" })).total).toBe(withPublished.length);
	});

	it("fallback 목록 조회는 미번역 글을 원문으로 포함하고 untranslated · where · sort를 지원한다", async () => {
		const client = createMemoryClient();
		const allEn = await client.entries.list({
			collection: "posts",
			draft: true,
			locale: "en",
			fallback: true,
			limit: 200,
		});
		expect(allEn.total).toBe(posts().length);
		const untranslated = await client.entries.list({
			collection: "posts",
			draft: true,
			locale: "en",
			fallback: true,
			publication: ["untranslated"],
			limit: 200,
		});
		expect(untranslated.total).toBeGreaterThan(0);
		expect(untranslated.items.every((entry) => !Object.hasOwn(entry.locales, "en"))).toBe(true);

		const sample =
			posts().find(
				(entry) => entry.slug !== null && Array.isArray(entry.fields.tags) && entry.fields.tags.length > 0,
			) ?? aPost();
		const tagId = (sample.fields.tags as string[])[0] ?? "";
		const byTag = await client.entries.list({
			collection: "posts",
			draft: true,
			where: { tags: { in: [tagId] }, slug: { eq: String(sample.slug) } },
			limit: 200,
		});
		expect(byTag.items.some((entry) => entry.id === sample.id)).toBe(true);

		const asc = await client.entries.list({
			collection: "posts",
			draft: true,
			sort: "updated_at",
			order: "asc",
			limit: 5,
		});
		expect(asc.items[0] && asc.items[1] && asc.items[0].updated_at <= asc.items[1].updated_at).toBe(true);
	});

	it("주소로도 읽는다", async () => {
		const client = createMemoryClient();
		const post = posts().find((entry) => entry.slug !== null) ?? aPost();
		const found = await client.entries.get({ collection: "posts", locale: post.locale, slug: post.slug ?? "" });
		expect(found.id).toBe(post.id);
	});

	it("고치면 준 값만 바뀌고 고친 시각이 뒤로 간다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const updated = await client.entries.update({ id: post.id, slug: "new-slug" });
		if (Array.isArray(updated)) throw new Error("글 하나를 고치면 글 하나가 돌아와야 한다");
		expect(updated).toMatchObject({ slug: "new-slug", fields: post.fields, folder_id: post.folder_id });
		expect(updated.updated_at.getTime()).toBeGreaterThanOrEqual(post.updated_at.getTime());
	});

	it("여러 글을 한 폴더로 옮긴다", async () => {
		const client = createMemoryClient();
		const ids = posts()
			.slice(0, 2)
			.map((entry) => entry.id);
		expect(await client.entries.update({ ids: [ids[0] ?? "", ids[1] ?? ""], folder_id: null })).toEqual(
			ids.map((id) => ({ id, folder_id: null })),
		);
		expect(
			client
				.getSnapshot()
				.entries.filter((entry) => ids.includes(entry.id))
				.map((e) => e.folder_id),
		).toEqual([null, null]);
	});

	it("발행하면 그 언어가 발행 상태가 되고, 발행을 내리면 초안이 된다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const published = await client.entries.publish({ id: post.id, published_at: "2026-12-01T00:00:00.000Z" });
		expect(published.locales[post.source_locale]).toBe("published");
		expect(published.published_at?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
		const drafted = await client.entries.unpublish({ id: post.id });
		expect(drafted).toMatchObject({ published_at: null, locales: { [post.source_locale]: "draft" } });
	});

	it("정렬을 고르지 않은 목록은 최근에 고친 순이고, 값이 같으면 id 순이다", async () => {
		const client = createMemoryClient();
		const edited = aPost(5);
		await client.entries.update({ id: edited.id, fields: edited.fields });
		const { items } = await client.entries.list({ collection: "posts", draft: true, limit: 200 });
		expect(items[0]?.id).toBe(edited.id);
		client.updateSnapshot((prev) => ({
			...prev,
			entries: prev.entries.map((entry) => ({ ...entry, updated_at: new Date(0) })).reverse(),
		}));
		const tied = (await client.entries.list({ collection: "posts", draft: true, limit: 200 })).items;
		expect(tied.map((entry) => entry.id)).toEqual(tied.map((entry) => entry.id).sort());
	});

	it("주소나 필수 필드가 비면 발행을 거절하고 초안으로 둔다", async () => {
		const client = createMemoryClient();
		const noSlug = posts().find((entry) => entry.slug === null);
		if (noSlug === undefined) throw new Error("기본 시나리오에 슬러그 없는 글이 있어야 한다");
		expect(await codeOf(client.entries.publish({ id: noSlug.id }))).toBe("BAD_REQUEST");
		expect((await client.entries.get({ id: noSlug.id })).locales).toEqual(noSlug.locales);
		const post = aPost();
		await client.entries.update({ id: post.id, fields: { ...post.fields, title: "" } });
		expect(await codeOf(client.entries.publish({ id: post.id }))).toBe("BAD_REQUEST");
	});

	it("고른 분기의 필수 하위 필드가 비거나 분기가 스키마에 없으면 발행을 거절한다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const schema = structuredClone(client.getSnapshot().schema);
		const url = { type: "text" as const, required: true };
		if (schema.collections.posts) {
			schema.collections.posts.fields.source = { type: "conditional", options: { link: { fields: { url } } } };
		}
		await client.schema.update(schema);
		const withSource = (source: unknown) =>
			client.entries.update({ id: post.id, fields: { ...post.fields, source } as Record<string, unknown> });
		await withSource({ option: "link", fields: { url: "" } });
		expect(await codeOf(client.entries.publish({ id: post.id }))).toBe("BAD_REQUEST");
		await withSource({ option: "사라짐", fields: {} });
		expect(await codeOf(client.entries.publish({ id: post.id }))).toBe("BAD_REQUEST");
		await withSource({ option: "link", fields: { url: "https://monti.dev" } });
		expect((await client.entries.publish({ id: post.id })).locales.ko).toBe("published");
	});

	it("필드나 본문이 휴지통에 있는 대상을 가리키면 발행을 거절하고, 되살리면 발행한다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const tag = (post.fields.tags as string[])[0] ?? "";
		const bodyImage = post.body?.blocks.find((block) => block.type === "image")?.attrs?.mediaId;
		for (const id of [tag, String(post.fields.cover), String(bodyImage)]) {
			await client.trash.move({ id });
			expect(await codeOf(client.entries.publish({ id: post.id }))).toBe("BAD_REQUEST");
			await client.trash.restore({ id });
		}
		expect((await client.entries.publish({ id: post.id })).locales.ko).toBe("published");
	});

	it("다른 글이 이미 발행한 주소로는 발행하지 못한다", async () => {
		const client = createMemoryClient();
		const live = posts().find((entry) => entry.locales.ko === "published" && entry.slug !== null);
		if (live === undefined) throw new Error("기본 시나리오에 발행된 글이 있어야 한다");
		// 발행본은 옛 주소 그대로이고 작업본만 새 주소다.
		await client.entries.update({ id: live.id, slug: "moved-away" });
		await client.entries.update({ id: aPost().id, slug: live.slug });
		expect(await codeOf(client.entries.publish({ id: aPost().id }))).toBe("CONFLICT");
		await client.entries.unpublish({ id: live.id });
		expect((await client.entries.publish({ id: aPost().id })).slug).toBe(live.slug);
	});

	it("복제한 글은 원문 언어만 있는 새 초안이고, 겹치지 않는 `-copy` 주소를 받는다", async () => {
		const client = createMemoryClient();
		const post = posts().find((entry) => entry.slug !== null && Object.keys(entry.locales).length > 1) ?? aPost();
		const copy = await client.entries.duplicate({ id: post.id });
		expect(copy.id).not.toBe(post.id);
		expect(copy.slug).toBe(`${post.slug}-copy`);
		expect(copy.locales).toEqual({ [post.source_locale]: "draft" });
		expect((await client.entries.duplicate({ id: post.id })).slug).toBe(`${post.slug}-copy-2`);
	});

	it("언어를 더하고 빼고 원문 언어를 바꾼다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		expect((await client.entries.addLocale({ id: post.id, locale: "ja" })).locales.ja).toBe("draft");
		expect(await client.entries.removeLocale({ id: post.id, locale: "ja" })).toEqual({ id: post.id, locale: "ja" });
		expect((await client.entries.get({ id: post.id })).locales).not.toHaveProperty("ja");
		await client.entries.addLocale({ id: post.id, locale: "en" });
		expect((await client.entries.setSourceLocale({ id: post.id, locale: "en" })).source_locale).toBe("en");
	});

	it("이미 있는 언어는 더하지 못하고, 원문 언어는 지우지 못하며, 없는 언어는 지우거나 원문으로 삼지 못한다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		expect(Object.keys(post.locales)).toEqual([post.source_locale]);
		const locale = post.source_locale;
		expect(await codeOf(client.entries.addLocale({ id: post.id, locale }))).toBe("CONFLICT");
		expect(await codeOf(client.entries.removeLocale({ id: post.id, locale }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.entries.removeLocale({ id: post.id, locale: "ja" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.entries.setSourceLocale({ id: post.id, locale: "ja" }))).toBe("NOT_FOUND");
		expect((await client.entries.get({ id: post.id })).locales).toEqual(post.locales);
	});

	it("목록의 한 쪽은 1~200개이고 시작 자리는 0 이상이다", async () => {
		const client = createMemoryClient();
		expect(await codeOf(client.entries.list({ limit: 201 }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.entries.list({ limit: 0 }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.media.list({ offset: -1 }))).toBe("BAD_REQUEST");
	});

	it("한 글을 가리키던 관계 칸을 다른 글로 바꾼다", async () => {
		const client = createMemoryClient();
		const [from, into] = client.getSnapshot().entries.filter((entry) => entry.collection === "tags");
		if (from === undefined || into === undefined) throw new Error("기본 시나리오에 태그가 둘 이상 있어야 한다");
		const result = await client.entries.replaceReferences({ from_id: from.id, into_id: into.id });
		expect(result.updated_ids.length).toBeGreaterThan(0);
		const values = client
			.getSnapshot()
			.entries.filter((entry) => result.updated_ids.includes(entry.id))
			.flatMap((entry) => Object.values(entry.fields).flat());
		expect(values).not.toContain(from.id);
		expect(values).toContain(into.id);
	});
});

describe("폴더 · 미디어 · 휴지통", () => {
	it("폴더를 만들고 이름과 위치를 바꾸며 같은 위치 중복 이름은 거절한다", async () => {
		const client = createMemoryClient();
		const folder = await client.folders.create({ scope: "posts", name: "새 폴더" });
		expect(folder).toMatchObject({ scope: "posts", name: "새 폴더", parent_id: null });
		expect(await codeOf(client.folders.create({ scope: "posts", name: "새 폴더" }))).toBe("CONFLICT");
		const parent = await client.folders.create({ scope: "posts", name: "상위 폴더" });
		const moved = await client.folders.update({ id: folder.id, name: "바꾼 폴더", parent_id: parent.id });
		expect(moved).toMatchObject({ name: "바꾼 폴더", parent_id: parent.id });
		expect(await client.folders.list({ scope: "posts" })).toContainEqual(moved);
	});

	it("폴더의 범위는 컬렉션이나 미디어이고, 부모는 같은 범위에 있는 폴더다", async () => {
		const client = createMemoryClient();
		const post = await client.folders.create({ scope: "posts", name: "글 폴더" });
		const media = await client.folders.create({ scope: "media", name: "미디어 폴더" });
		expect(await codeOf(client.folders.create({ scope: "없음", name: "a" }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.folders.create({ scope: "posts", name: "a", parent_id: "없음" }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.folders.create({ scope: "posts", name: "a", parent_id: media.id }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.folders.update({ id: post.id, parent_id: media.id }))).toBe("BAD_REQUEST");
	});

	it("업로드 티켓을 받은 키만 파일로 등록하고, 등록하면 티켓을 다 쓴다", async () => {
		const client = createMemoryClient();
		expect(await codeOf(client.media.create({ key: "모르는-키" }))).toBe("BAD_REQUEST");
		const ticket = await client.media.startUpload({ mime_type: "image/png", size: 42 });
		const file = await client.media.create({ key: ticket.key, filename: "a.png", width: 10, height: 5 });
		expect(file).toMatchObject({ filename: "a.png", mime_type: "image/png", size: 42, uses: [] });
		expect(await client.media.get({ id: file.id })).toEqual(file);
		expect(await codeOf(client.media.create({ key: ticket.key }))).toBe("CONFLICT");
		await client.trash.move({ id: file.id });
		expect(await codeOf(client.media.create({ key: ticket.key }))).toBe("CONFLICT");
	});

	it("파일은 티켓을 받은 키로만 바꾸고, 다른 파일이 쓰는 키는 거절한다", async () => {
		const client = createMemoryClient();
		const [a, b] = client.getSnapshot().media;
		if (a === undefined || b === undefined) throw new Error("기본 시나리오에 파일이 둘 이상 있어야 한다");
		expect(await codeOf(client.media.update({ id: a.id, key: b.key }))).toBe("CONFLICT");
		expect(await codeOf(client.media.update({ id: a.id, key: "모르는-키" }))).toBe("BAD_REQUEST");
		const ticket = await client.media.startUpload({ mime_type: "image/webp", size: 7 });
		const replaced = await client.media.update({ id: a.id, key: ticket.key });
		expect(replaced).toMatchObject({ key: ticket.key, mime_type: "image/webp", size: 7 });
	});

	it("파일은 미디어 폴더에만 넣고, 거절된 등록은 티켓을 쓰지 않는다", async () => {
		const client = createMemoryClient();
		const file = client.getSnapshot().media[0];
		const postFolder = client.getSnapshot().folders.find((folder) => folder.scope === "posts");
		if (file === undefined || postFolder === undefined) throw new Error("기본 시나리오에 파일과 글 폴더가 있어야 한다");
		const folder_id = postFolder.id;
		const { key } = await client.media.startUpload({ mime_type: "image/png", size: 1 });
		expect(await codeOf(client.media.create({ key, folder_id }))).toBe("BAD_REQUEST");
		expect((await client.media.create({ key })).key).toBe(key);
		expect(await codeOf(client.media.update({ id: file.id, folder_id }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.media.update({ ids: [file.id], folder_id }))).toBe("BAD_REQUEST");
	});

	it("바뀐 값이 없으면 파일의 고친 시각은 그대로다", async () => {
		const client = createMemoryClient();
		const file = client.getSnapshot().media[0];
		if (file === undefined) throw new Error("기본 시나리오에 파일이 있어야 한다");
		const { id, filename, folder_id, updated_at } = file;
		expect(await client.media.update({ id, filename, folder_id })).toMatchObject({ updated_at });
		expect(await client.media.update({ ids: [id], folder_id })).toMatchObject([{ updated_at }]);
		expect(await client.media.update({ ids: [id], folder_id: null })).not.toMatchObject([{ updated_at }]);
	});

	it("미디어 목록을 고친 시각으로 세우고, 값이 같으면 id 순이다", async () => {
		const client = createMemoryClient();
		client.updateSnapshot((prev) => {
			const [base] = prev.media;
			if (base === undefined) throw new Error("기본 시나리오에 파일이 있어야 한다");
			const at = (id: string, day: number) => ({ ...base, id, updated_at: new Date(Date.UTC(2026, 0, day)) });
			return { ...prev, media: [at("b", 1), at("c", 2), at("a", 1)] };
		});
		const ids = async (order: "asc" | "desc") =>
			(await client.media.list({ sort: "updated_at", order })).items.map((item) => item.id);
		expect(await ids("desc")).toEqual(["c", "a", "b"]);
		expect(await ids("asc")).toEqual(["a", "b", "c"]);
	});

	it("미디어 목록은 폴더 · 종류 · 이름으로 거른다", async () => {
		const client = createMemoryClient();
		const media = client.getSnapshot().media;
		const images = await client.media.list({ kind: "image", limit: 200 });
		expect(images.total).toBe(media.filter((file) => file.mime_type.startsWith("image/")).length);
		const name = media[0]?.filename ?? "";
		const searched = await client.media.list({ search: name.toUpperCase() });
		expect(searched.items.every((file) => file.filename.toLowerCase().includes(name.toLowerCase()))).toBe(true);
		const root = await client.media.list({ folder_id: null, limit: 200 });
		expect(root.items.every((file) => file.folder_id === null)).toBe(true);
	});

	it("파일 정보를 고치고 여러 파일을 한 폴더로 옮긴다", async () => {
		const client = createMemoryClient();
		const [a, b] = client.getSnapshot().media;
		if (a === undefined || b === undefined) throw new Error("기본 시나리오에 파일이 둘 이상 있어야 한다");
		const renamed = await client.media.update({ id: a.id, filename: "새 이름.png", folder_id: undefined });
		expect(renamed).toMatchObject({ filename: "새 이름.png", folder_id: a.folder_id, width: a.width, key: a.key });
		const moved = await client.media.update({ ids: [a.id, b.id], folder_id: null });
		expect(Array.isArray(moved) && moved.map((file) => file.folder_id)).toEqual([null, null]);
	});

	it("휴지통으로 옮긴 글은 목록에서 빠지고, 복원하면 초안으로 돌아온다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		expect(await client.trash.move({ id: post.id })).toEqual({ kind: "entry", id: post.id });
		expect(await codeOf(client.entries.get({ id: post.id }))).toBe("NOT_FOUND");
		expect((await client.trash.get({ id: post.id })).name).toBe(post.slug);
		await client.trash.restore({ id: post.id });
		const restored = await client.entries.get({ id: post.id });
		expect(Object.values(restored.locales).every((state) => state === "draft")).toBe(true);
		expect((await client.trash.list({})).some((item) => item.id === post.id)).toBe(false);
	});

	it("휴지통에서 하나 · 여러 개 · 어떤 시각 전 · 전부를 영구 삭제한다", async () => {
		const client = createMemoryClient();
		const items = await client.trash.list({});
		const [first, second] = items;
		if (first === undefined || second === undefined) throw new Error("기본 시나리오의 휴지통에 둘 이상 있어야 한다");
		expect(await client.trash.delete({ id: first.id })).toEqual({ kind: first.kind, id: first.id });
		expect(await client.trash.delete({ ids: [second.id] })).toEqual([{ kind: second.kind, id: second.id }]);
		const oldest = Math.min(...items.map((item) => item.trashed_at.getTime()));
		expect(await client.trash.delete({ before: new Date(oldest).toISOString() })).toEqual([]);
		await client.trash.delete({ all: true });
		expect(await client.trash.list({})).toEqual([]);
		expect(client.getSnapshot().trashedEntries).toEqual([]);
	});

	it("파일과 폴더도 휴지통으로 옮긴다", async () => {
		const client = createMemoryClient();
		const file = client.getSnapshot().media[0];
		const folder = client.getSnapshot().folders[0];
		if (file === undefined || folder === undefined) throw new Error("기본 시나리오에 파일과 폴더가 있어야 한다");
		expect(await client.trash.move({ id: file.id })).toEqual({ kind: "media", id: file.id });
		expect(await client.trash.move({ id: folder.id })).toEqual({ kind: "folder", id: folder.id });
		expect(client.getSnapshot().trashedMedia[0]).toEqual(file);
		expect(client.getSnapshot().folders.some((item) => item.id === folder.id)).toBe(false);
	});
});

describe("폴더 휴지통", () => {
	/** 폴더 `안내`(글 · 하위 폴더 · 하위 폴더의 글)와, 그보다 먼저 따로 버린 글 하나. */
	async function trashedFolder() {
		const client = createMemoryClient();
		const { folders, entries } = client.getSnapshot();
		const child = folders.find((folder) => folder.scope === "posts" && folder.parent_id !== null);
		const root = folders.find((folder) => folder.id === child?.parent_id);
		if (child === undefined || root === undefined) throw new Error("기본 시나리오에 하위 폴더가 있어야 한다");
		const inside = entries.filter((entry) => entry.folder_id === root.id || entry.folder_id === child.id);
		const [alone, ...together] = inside.map((entry) => entry.id);
		if (alone === undefined || together.length === 0) throw new Error("폴더 안에 글이 둘 이상 있어야 한다");
		await client.trash.move({ id: alone });
		await client.trash.move({ id: root.id });
		const activeIds = () => {
			const now = client.getSnapshot();
			return new Set([...now.entries, ...now.folders, ...now.media].map((item) => item.id));
		};
		return { client, root, child, alone, together, activeIds };
	}

	it("폴더를 버리면 하위 폴더와 안의 글도 함께 빠지고, 휴지통에는 폴더 한 줄만 는다", async () => {
		const { client, root, child, alone, together, activeIds } = await trashedFolder();
		expect([root.id, child.id, ...together].filter((id) => activeIds().has(id))).toEqual([]);
		const before = fixturesOf("default").trash.map((item) => item.id);
		expect((await client.trash.list({})).map((item) => item.id)).toEqual([root.id, alone, ...before]);
	});

	it("폴더를 되살리면 함께 들어간 것만 돌아오고, 먼저 따로 버린 글은 휴지통에 남는다", async () => {
		const { client, root, child, alone, together, activeIds } = await trashedFolder();
		await client.trash.restore({ id: root.id });
		expect([root.id, child.id, ...together].filter((id) => !activeIds().has(id))).toEqual([]);
		expect(activeIds().has(alone)).toBe(false);
		expect((await client.trash.get({ id: alone })).id).toBe(alone);
		const restored = client.getSnapshot().entries.filter((entry) => together.includes(entry.id));
		expect(restored.flatMap((entry) => Object.values(entry.locales)).every((state) => state === "draft")).toBe(true);
	});

	it("폴더를 영구 삭제하면 함께 들어간 것도 지우고, 먼저 따로 버린 글은 남긴다", async () => {
		const { client, root, alone, together, activeIds } = await trashedFolder();
		await client.trash.delete({ ids: [root.id] });
		expect(together.filter((id) => activeIds().has(id))).toEqual([]);
		const { trashedEntries, trashedFolders } = client.getSnapshot();
		const left = trashedEntries.map((entry) => entry.id);
		expect(together.filter((id) => left.includes(id))).toEqual([]);
		expect(left).toContain(alone);
		expect(trashedFolders).toEqual([]);
	});

	it("미디어 폴더를 버리고 되살리면 안의 파일도 함께 간다", async () => {
		const client = createMemoryClient();
		const { media } = client.getSnapshot();
		const folderId = media.find((file) => file.folder_id !== null)?.folder_id ?? "";
		const inside = media.filter((file) => file.folder_id === folderId).map((file) => file.id);
		const listed = async () => (await client.media.list({ folder_id: folderId })).items.map((file) => file.id).sort();
		await client.trash.move({ id: folderId });
		expect(await listed()).toEqual([]);
		await client.trash.restore({ id: folderId });
		expect(await listed()).toEqual([...inside].sort());
	});
});

describe("설정 · 키 · 템플릿 · 번역 상태 · 로그인", () => {
	it("키는 비밀값의 끝 네 자리만 남기고, 고치고 지운다", async () => {
		const client = createMemoryClient();
		const key = await client.keys.create({ service: "openai", name: "새 키", secret: "sk-abcd1234" });
		expect(key).toMatchObject({ name: "새 키", last4: "1234" });
		expect(await client.keys.update({ id: key.id, name: "바꾼 키", secret: "sk-9999" })).toMatchObject({
			name: "바꾼 키",
			last4: "9999",
		});
		expect(await client.keys.check({ id: key.id })).toEqual({ ok: true });
		await client.keys.delete({ id: key.id });
		expect((await client.keys.list({})).some((item) => item.id === key.id)).toBe(false);
	});

	it("템플릿을 만들고 컬렉션으로 거르고 고치고 지운다", async () => {
		const client = createMemoryClient();
		const content = { blocks: [] };
		const template = await client.templates.create({ collection: "tags", name: "태그 틀", content });
		expect((await client.templates.list({ collection: "tags" })).map((item) => item.id)).toContain(template.id);
		expect((await client.templates.list({ collection: "posts" })).map((item) => item.id)).not.toContain(template.id);
		expect(await client.templates.update({ id: template.id, name: "바꾼 틀" })).toMatchObject({
			name: "바꾼 틀",
			content,
		});
		await client.templates.delete({ id: template.id });
		expect(await codeOf(client.templates.get({ id: template.id }))).toBe("NOT_FOUND");
	});

	it("템플릿을 지우면 파일의 쓰는 곳에서도 빠진다", async () => {
		const client = createMemoryClient();
		const template = client.getSnapshot().templates[0];
		const file = client.getSnapshot().media[0];
		if (template === undefined || file === undefined) throw new Error("기본 시나리오에 템플릿과 파일이 있어야 한다");
		const use = { source_kind: "template" as const, source_id: template.id, field_path: "content" };
		client.updateSnapshot((prev) => ({
			...prev,
			media: prev.media.map((item) => (item.id === file.id ? { ...item, uses: [...item.uses, use] } : item)),
		}));
		await client.templates.delete({ id: template.id });
		expect((await client.media.get({ id: file.id })).uses).toEqual(file.uses);
	});

	it("스키마를 통째로 바꾼다", async () => {
		const client = createMemoryClient();
		const schema = await client.schema.get({});
		const next = { ...schema, locales: ["ko"] };
		expect(await client.schema.update(next)).toEqual(next);
		expect((await client.schema.get({})).locales).toEqual(["ko"]);
	});

	it("번역 언어의 상태를 읽고, 원문 언어는 NOT_FOUND다", async () => {
		const client = createMemoryClient();
		const entry = client
			.getSnapshot()
			.entries.find((item) => Object.keys(item.locales).some((code) => code !== item.source_locale));
		if (entry === undefined) throw new Error("기본 시나리오에 번역 언어가 있는 글이 있어야 한다");
		const locale = Object.keys(entry.locales).find((code) => code !== entry.source_locale) ?? "";
		const status = await client.translationStatus.get({ id: entry.id, locale });
		expect(status).toMatchObject({ id: entry.id, locale, source_locale: entry.source_locale, blocks: [] });
		expect(await codeOf(client.translationStatus.get({ id: entry.id, locale: entry.source_locale }))).toBe("NOT_FOUND");
		const counts = await client.translationStatus.list({ id: entry.id });
		expect(counts.map((row) => row.locale)).toContain(locale);
	});

	it("로그인은 픽스처 관리자의 이메일만 들이고, 로그아웃하면 관리자가 없다", async () => {
		const client = createMemoryClient();
		const admin = client.getSnapshot().admin;
		expect(await client.session.get({ token: "" })).toEqual({ admin });
		await client.session.delete({ token: "" });
		expect(await client.session.get({ token: "" })).toEqual({ admin: null });
		expect(await codeOf(client.session.create({ email: "other@example.dev", password: "x" }))).toBe("UNAUTHORIZED");
		await client.session.create({ email: admin.email, password: "아무거나" });
		expect(await client.session.get({ token: "" })).toEqual({ admin });
	});
});
