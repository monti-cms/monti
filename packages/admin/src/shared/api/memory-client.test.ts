import type { Monti } from "@monti-cms/core";
import type { CollectionIcon } from "@monti-cms/core/icons";
import type { HttpClient } from "@monti-cms/http/client";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { Block, Entry, In } from "../../data/types.ts";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { adminCallOf, observeAdminCall } from "./call.ts";
import { type AdminClient, AdminClientError } from "./client.ts";
import { createMemoryClient } from "./memory-client.ts";
import { publicationReview } from "./publication-review.ts";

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

const reviewed = async (client: AdminClient, id: string, locale?: string) =>
	publicationReview(await client.entries.get({ id, locale, draft: true }));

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
		expect(done).toHaveBeenCalledWith({ name: fixturesOf("default").siteName, dev: true, storage: {} });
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
		await expect(client.entries.publish(await reviewed(client, aPost().id))).rejects.toBe(error);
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

	it("고치면 준 값만 바뀌고 고친 시각이 뒤로 간다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const updated = await client.entries.update({ id: post.id, slug: "new-slug" });
		if (Array.isArray(updated)) throw new Error("글 하나를 고치면 글 하나가 돌아와야 한다");
		expect(updated).toMatchObject({ slug: "new-slug", fields: post.fields, folder_id: post.folder_id });
		expect(Date.parse(updated.updated_at)).toBeGreaterThanOrEqual(post.updated_at.getTime());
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
		const published = await client.entries.publish({
			...(await reviewed(client, post.id)),
			published_at: "2026-12-01T00:00:00.000Z",
		});
		expect(published.locales[post.source_locale]).toBe("published");
		expect(published.published_at).toBe("2026-12-01T00:00:00.000Z");
		const drafted = await client.entries.unpublish(await reviewed(client, post.id));
		expect(drafted).toMatchObject({ published_at: null, locales: { [post.source_locale]: "draft" } });
	});

	it("기본 데모의 맨 위 폴더에는 원문이 바뀐 영어 번역과 모두 확인한 영어 번역이 하나씩 있다", async () => {
		const roots = new Set(posts().flatMap((entry) => (entry.folder_id === null ? [entry.id] : [])));
		const english = await createMemoryClient().translationStatus.list({ collection: "posts", locale: "en" });
		const counts = english.filter(({ id }) => roots.has(id)).map((each) => [each.outdated_count, each.unseen_count]);
		expect(counts.filter(([outdated]) => outdated !== 0)).toEqual([[2, 0]]);
		expect(counts.filter(([outdated, unseen]) => outdated === 0 && unseen === 0)).toHaveLength(1);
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
		expect(await codeOf(client.entries.publish(await reviewed(client, noSlug.id)))).toBe("BAD_REQUEST");
		expect((await client.entries.get({ id: noSlug.id })).locales).toEqual(noSlug.locales);
		const post = aPost();
		await client.entries.update({ id: post.id, fields: { ...post.fields, title: "" } });
		expect(await codeOf(client.entries.publish(await reviewed(client, post.id)))).toBe("BAD_REQUEST");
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
		expect(await codeOf(client.entries.publish(await reviewed(client, post.id)))).toBe("BAD_REQUEST");
		await withSource({ option: "사라짐", fields: {} });
		expect(await codeOf(client.entries.publish(await reviewed(client, post.id)))).toBe("BAD_REQUEST");
		await withSource({ option: "link", fields: { url: "https://monti.dev" } });
		expect((await client.entries.publish(await reviewed(client, post.id))).locales.ko).toBe("published");
	});

	it("필드나 본문이 휴지통에 있는 대상을 가리키면 발행을 거절하고, 되살리면 발행한다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const tag = (post.fields.tags as string[])[0] ?? "";
		const bodyImage = post.body?.blocks.find((block) => block.type === "image")?.attrs?.mediaId;
		for (const id of [tag, String(post.fields.cover), String(bodyImage)]) {
			await client.trash.move({ id });
			expect(await codeOf(client.entries.publish(await reviewed(client, post.id)))).toBe("BAD_REQUEST");
			await client.trash.restore({ id });
		}
		expect((await client.entries.publish(await reviewed(client, post.id))).locales.ko).toBe("published");
	});

	it("다른 글이 이미 발행한 주소로는 발행하지 못한다", async () => {
		const client = createMemoryClient();
		const live = posts().find((entry) => entry.locales.ko === "published" && entry.slug !== null);
		if (live === undefined) throw new Error("기본 시나리오에 발행된 글이 있어야 한다");
		// 발행본은 옛 주소 그대로이고 작업본만 새 주소다.
		await client.entries.update({ id: live.id, slug: "moved-away" });
		await client.entries.update({ id: aPost().id, slug: live.slug });
		expect(await codeOf(client.entries.publish(await reviewed(client, aPost().id)))).toBe("CONFLICT");
		await client.entries.unpublish(await reviewed(client, live.id));
		expect((await client.entries.publish(await reviewed(client, aPost().id))).slug).toBe(live.slug);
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
		const { id, filename, folder_id } = file;
		const updated_at = file.updated_at.toISOString();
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
		expect(await client.trash.get({ id: post.id })).toMatchObject({
			kind: "entry",
			id: post.id,
			scope: post.collection,
			name: post.fields.title,
		});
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
		expect(await codeOf(client.trash.delete({ ids: [second.id, "없음"] }))).toBe("NOT_FOUND");
		expect((await client.trash.list({})).some((item) => item.id === second.id)).toBe(true);
		expect(await client.trash.delete({ ids: [second.id] })).toEqual([{ kind: second.kind, id: second.id }]);
		const oldest = Math.min(...items.map((item) => Date.parse(item.trashed_at)));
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
		expect(await client.trash.get({ id: file.id })).toMatchObject({
			kind: "media",
			id: file.id,
			scope: "media",
			name: file.filename,
			mime_type: file.mime_type,
			url: file.url,
		});
		expect(await client.trash.get({ id: folder.id })).toMatchObject({
			kind: "folder",
			id: folder.id,
			scope: folder.scope,
			name: folder.name,
		});
		expect(client.getSnapshot().trashedMedia[0]).toEqual(file);
		expect(client.getSnapshot().folders.some((item) => item.id === folder.id)).toBe(false);
	});

	it("휴지통 글의 이름은 대표 텍스트 필드(name 포함)를 쓰고 비어 있으면 슬러그·null로 폴백한다", async () => {
		const client = createMemoryClient();
		const tag = client.getSnapshot().entries.find((entry) => entry.collection === "tags");
		if (tag === undefined) throw new Error("기본 시나리오에 태그가 있어야 한다");
		const emptyTitle = await client.entries.create({
			collection: "posts",
			locale: "ko",
			slug: "fallback-slug",
			fields: { title: "" },
		});
		const blank = await client.entries.create({
			collection: "posts",
			locale: "ko",
			slug: null,
			fields: {},
		});
		await client.trash.move({ id: tag.id });
		await client.trash.move({ id: emptyTitle.id });
		await client.trash.move({ id: blank.id });
		expect(await client.trash.get({ id: tag.id })).toMatchObject({ scope: "tags", name: tag.fields.name });
		expect(await client.trash.get({ id: emptyTitle.id })).toMatchObject({ scope: "posts", name: "fallback-slug" });
		expect(await client.trash.get({ id: blank.id })).toMatchObject({ scope: "posts", name: null });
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

describe("설정 · 키 · 템플릿 · 로그인", () => {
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

	it("등록된 키 서비스를 돌려주고, 등록되지 않은 서비스의 키는 저장과 연결 확인을 거절한다", async () => {
		const mail = { service: "mail", label: "메일", plugin: "newsletter" };
		const client = createMemoryClient({ keyServices: [mail] });
		const services = await client.keys.services({});
		const [stored] = (await client.keys.list({})).filter((item) => item.service === "openai");

		expect(services).toEqual([mail]);
		expect([
			await codeOf(client.keys.create({ service: "openai", name: "새 키", secret: "sk-1234" })),
			await codeOf(client.keys.check({ service: "openai", secret: "sk-1234" })),
			await codeOf(client.keys.check({ id: stored?.id ?? "" })),
		]).toEqual(["BAD_REQUEST", "NOT_FOUND", "NOT_FOUND"]);
		expect(await client.keys.check({ service: "mail", secret: "sk-1234" })).toEqual({ ok: true });
	});

	it("API 주소를 받는 서비스의 키만 공개 https 주소를 정리해 저장하고 고치며, 나머지는 core처럼 거절한다", async () => {
		const client = createMemoryClient();
		const service = "openai-compatible";
		const base_url = "https://api.moonshot.ai/v1";
		const key = await client.keys.create({ service, name: "새 호환 키", secret: "sk-1", base_url: ` ${base_url}/ ` });
		const plain = await client.keys.create({ service: "openai", name: "새 키", secret: "sk-1" });
		expect([key.base_url, plain.base_url]).toEqual([base_url, null]);
		expect((await client.keys.update({ id: key.id, name: "이름만" })).base_url).toBe(base_url);
		expect((await client.keys.update({ id: key.id, name: "같은 주소", base_url: `${base_url}/` })).last4).toBe("sk-1");
		const other = "https://llm.example.com";
		expect(await codeOf(client.keys.update({ id: key.id, name: "주소만", base_url: other }))).toBe("BAD_REQUEST");
		expect(client.getSnapshot().keys.find(({ id }) => id === key.id)).toMatchObject({ name: "같은 주소", base_url });
		const moved = await client.keys.update({ id: key.id, name: "주소도", secret: "sk-2", base_url: other });
		expect(moved).toMatchObject({ base_url: other, last4: "sk-2" });
		expect(await client.keys.check({ id: key.id })).toEqual({ ok: true });
		expect(await client.keys.check({ service, secret: "sk-1", base_url })).toEqual({ ok: true });
		expect(
			await Promise.all(
				[
					client.keys.create({ service, name: "주소 없음", secret: "sk-1" }),
					client.keys.create({ service, name: "로컬", secret: "sk-1", base_url: "https://localhost/v1" }),
					client.keys.create({ service: "openai", name: "공식", secret: "sk-1", base_url }),
					client.keys.update({ id: key.id, name: "빈 주소", secret: "sk-1", base_url: "" }),
					client.keys.update({ id: plain.id, name: "공식", secret: "sk-1", base_url }),
					client.keys.check({ service, secret: "sk-1" }),
					client.keys.check({ id: plain.id, base_url }),
					client.keys.check({ id: key.id, base_url }),
				].map(codeOf),
			),
		).toEqual(Array.from({ length: 8 }, () => "BAD_REQUEST"));
	});

	it("키의 서비스는 새 비밀값과 함께만 core처럼 등록된 서비스로 바꾸고, 주소는 바뀐 서비스를 따른다", async () => {
		const client = createMemoryClient();
		const base_url = "https://api.moonshot.ai/v1";
		const { id } = await client.keys.create({ service: "openai", name: "새 키", secret: "sk-1111" });
		const stored = () => client.getSnapshot().keys.find((key) => key.id === id);
		const before = stored();
		const secret = "sk-2222";
		const refused = [
			{ service: "google" },
			{ service: "없는 서비스", secret },
			{ service: "openai-compatible", secret },
			{ service: "openai-compatible", secret, base_url: "https://localhost/v1" },
			{ service: "google", secret, base_url },
		];
		for (const input of refused) {
			expect(await codeOf(client.keys.update({ id, name: "바꾼 키", ...input }))).toBe("BAD_REQUEST");
		}
		expect(stored()).toEqual(before);
		expect((await client.keys.update({ id, name: "같은 서비스", service: "openai" })).last4).toBe("1111");
		const compatible = { service: "openai-compatible", name: "호환 키", base_url };
		expect(await client.keys.update({ id, secret, ...compatible })).toMatchObject({ ...compatible, last4: "2222" });
		const google = { service: "google", name: "구글 키" };
		expect(await client.keys.update({ id, secret: "gk-3333", ...google })).toMatchObject({
			...google,
			last4: "3333",
			base_url: null,
		});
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

	it("스키마는 부분 수정·기준 스키마 충돌(CONFLICT)·잘못된 언어 목록(BAD_REQUEST)을 core 규칙대로 처리한다", async () => {
		const client = createMemoryClient();
		const initial = await client.schema.get({});
		const updated = await client.schema.update({ locales: ["ko", "zh-Hans"], expected: { locales: initial.locales } });
		expect(updated).toEqual({ locales: ["ko", "zh-Hans"], collections: initial.collections });
		expect(await codeOf(client.schema.update({ locales: ["ko"], expected: { locales: initial.locales } }))).toBe(
			"CONFLICT",
		);
		expect(await codeOf(client.schema.update({ locales: [] }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.schema.update({ locales: ["ko", "KO"] }))).toBe("BAD_REQUEST");
		expect(await codeOf(client.schema.update({ locales: ["ko/kr"] }))).toBe("BAD_REQUEST");
		expect((await client.schema.get({})).locales).toEqual(["ko", "zh-Hans"]);
	});

	it("회귀: 기준 스키마의 컬렉션에 목록에 없는 아이콘이 있으면 충돌보다 먼저 BAD_REQUEST로 거절한다", async () => {
		const client = createMemoryClient();
		const { collections } = await client.schema.get({});
		const icon = "no-such-icon" as CollectionIcon;
		const expected = { collections: { ...collections, posts: { label: "글", fields: {}, icon } } };
		expect(await codeOf(client.schema.update({ collections, expected }))).toBe("BAD_REQUEST");
	});

	it("회귀: 읽어 둔 뒤 컬렉션·필드·분기·하위 필드의 순서만 바뀌어도 CONFLICT이고, 정의 안의 속성 순서는 보지 않는다", async () => {
		const client = createMemoryClient();
		type Collections = Awaited<ReturnType<typeof client.schema.get>>["collections"];
		const text = { type: "text", label: "글" } as const;
		const start = {
			collections: ["posts", "tags"],
			fields: ["title", "hero"],
			options: ["a", "b"],
			subfields: ["x", "y"],
		};
		const map = ({ collections, fields, options, subfields }: typeof start): Collections => {
			const inOrder = <T>(names: string[], itemOf: (name: string) => T) =>
				Object.fromEntries(names.map((name) => [name, itemOf(name)]));
			const hero = {
				type: "conditional",
				options: inOrder(options, () => ({ fields: inOrder(subfields, () => text) })),
			} as const;
			return inOrder(collections, () => ({ fields: inOrder(fields, (name) => (name === "hero" ? hero : text)) }));
		};
		for (const part of ["collections", "fields", "options", "subfields"] as const) {
			const moved = map({ ...start, [part]: start[part].toReversed() });
			await client.schema.update({ collections: moved });
			const stale = client.schema.update({ collections: {}, expected: { collections: map(start) } });
			expect([part, await codeOf(stale)]).toEqual([part, "CONFLICT"]);
			expect(JSON.stringify((await client.schema.get({})).collections)).toBe(JSON.stringify(moved));
		}
		await client.schema.update({ collections: { tags: { label: "태그", body: true, fields: { name: text } } } });
		const expected = { tags: { fields: { name: { label: "글", type: "text" as const } }, body: true, label: "태그" } };
		expect((await client.schema.update({ collections: {}, expected: { collections: expected } })).collections).toEqual(
			{},
		);
	});

	it("로그인은 픽스처 관리자의 이메일만 들이고, 로그아웃하면 관리자가 없다", async () => {
		const client = createMemoryClient();
		const admin = client.getSnapshot().admin;
		expect(await client.session.get()).toEqual({ admin });
		await client.session.delete();
		expect(await client.session.get()).toEqual({ admin: null });
		expect(await codeOf(client.session.create({ email: "other@example.dev", password: "x" }))).toBe("UNAUTHORIZED");
		expect(await client.session.create({ email: admin.email, password: "아무거나" })).toEqual({ ok: true });
		expect(await client.session.get()).toEqual({ admin });
	});
});

const paragraph = (id: string, text: string): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });

/** `entries.update`가 돌려준 글 하나. */
function one(result: Entry | { id: string }[]): Entry {
	if (Array.isArray(result)) throw new Error("글 하나를 고치면 글 하나가 돌아와야 한다");
	return result;
}

/** 한국어 원문과 영어 · 일본어 번역 초안을 가진 글 하나. 원문 본문에는 문단과, 문단을 품은 인용이 있다. */
async function translatedPost() {
	const client = createMemoryClient();
	const body = {
		blocks: [paragraph("k1", "첫 문단"), { id: "kq", type: "quote", children: [paragraph("k2", "인용")] }],
	};
	const fields = { title: "한국어 제목", summary: "한국어 요약" };
	const source = await client.entries.create({ collection: "posts", locale: "ko", slug: "source", fields, body });
	const { id } = source;
	await client.entries.addLocale({
		id,
		locale: "en",
		slug: "english",
		fields: { title: "English title" },
		body: { blocks: [paragraph("e1", "First"), paragraph("e2", "Quote")] },
	});
	const ja = await client.entries.addLocale({ id, locale: "ja" });
	const draft = (locale?: string) => client.entries.get({ id, locale, draft: true });
	const live = (locale: string) => client.entries.get({ id, locale, draft: false });
	const en = await draft("en");
	return { client, id, source, en, ja, draft, live };
}

describe("언어마다의 작업본", () => {
	it("고른 언어의 작업본을 읽고, 언어를 생략하면 원문이며, 글에 없는 언어는 NOT_FOUND다", async () => {
		const { client, id, en, draft } = await translatedPost();
		expect(await draft()).toMatchObject({ locale: "ko", slug: "source", fields: { title: "한국어 제목" } });
		expect(await draft("en")).toEqual(en);
		expect(en).toMatchObject({
			locale: "en",
			source_locale: "ko",
			slug: "english",
			locales: { ko: "draft", en: "draft", ja: "draft" },
		});
		expect(await codeOf(draft("de"))).toBe("NOT_FOUND");
		expect(await codeOf(client.entries.update({ id, locale: "de", slug: "x" }))).toBe("NOT_FOUND");
	});

	it("한 언어를 고쳐도 다른 언어의 작업본은 그대로다", async () => {
		const { client, id, en, draft } = await translatedPost();
		await client.entries.update({ id, fields: { title: "고친 원문" } });
		expect(await draft("en")).toEqual(en);
		const source = await draft();
		const edited = one(await client.entries.update({ id, locale: "en", slug: "edited", fields: { title: "Edited" } }));
		expect(edited).toMatchObject({ locale: "en", slug: "edited", fields: { title: "Edited" }, body: en.body });
		expect(Date.parse(edited.updated_at)).toBeGreaterThan(Date.parse(en.updated_at));
		expect(await draft("en")).toEqual(edited);
		expect(await draft()).toEqual(source);
	});

	it("동시 수정은 고치는 언어의 버전으로 가린다", async () => {
		const { client, id, en } = await translatedPost();
		const expected_version = en.version;
		await client.entries.update({ id, slug: "source-2" });
		const update = { id, locale: "en", fields: { title: "Edited" }, expected_version };
		expect(one(await client.entries.update(update)).fields.title).toBe("Edited");
		expect(await codeOf(client.entries.update(update))).toBe("CONFLICT");
	});

	it("슬러그는 같은 컬렉션의 같은 언어끼리만 겹치지 않으면 된다", async () => {
		const { client } = await translatedPost();
		const other = await client.entries.create({ collection: "posts", locale: "ko", slug: "english", fields: {} });
		expect(other.slug).toBe("english");
		expect(await codeOf(client.entries.update({ id: other.id, slug: "source" }))).toBe("CONFLICT");
		await client.entries.addLocale({ id: other.id, locale: "en", slug: "source" });
		expect(await codeOf(client.entries.update({ id: other.id, locale: "en", slug: "english" }))).toBe("CONFLICT");
	});

	it("픽스처에 작업본이 없는 번역 언어는 원문 값을 보이다가, 글을 고치면 그때 값으로 남는다", async () => {
		const client = createMemoryClient();
		const post = posts().find((entry) => entry.locales.en === "draft") ?? aPost();
		const en = await client.entries.get({ id: post.id, locale: "en", draft: true });
		expect(en).toMatchObject({ locale: "en", fields: post.fields, slug: post.slug, published_at: null });
		const { locales } = one(await client.entries.update({ id: post.id, fields: { title: "고친 원문" } }));
		expect(await client.entries.get({ id: post.id, locale: "en", draft: true })).toEqual({ ...en, locales });
	});

	it("픽스처가 번역 작업본의 일부만 적으면 나머지는 원문 값을 보인다", async () => {
		const client = createMemoryClient();
		const post = posts().find((entry) => entry.locales.en !== undefined) ?? aPost();
		const translations = { [post.id]: { en: { fields: { title: "English" } } } };
		client.updateSnapshot((prev) => ({ ...prev, translations }));
		const en = await client.entries.get({ id: post.id, locale: "en", draft: true });
		expect(en).toMatchObject({
			locale: "en",
			fields: { title: "English" },
			slug: post.slug,
			updated_at: post.updated_at.toISOString(),
		});
	});

	it("원문 대체 목록은 번역한 글은 고른 언어의 값으로, 번역하지 않은 글은 원문으로 보이고 그 값으로 찾는다", async () => {
		const { client, id } = await translatedPost();
		const input = { collection: "posts", locale: "en", fallback: true, draft: true, limit: 200 };
		const { items } = await client.entries.list(input);
		expect(items.find((entry) => entry.id === id)).toMatchObject({ locale: "en", fields: { title: "English title" } });
		expect(items.find((entry) => entry.id === aPost().id)).toMatchObject({ locale: "ko", fields: aPost().fields });
		const idsFor = async (search: string) =>
			(await client.entries.list({ ...input, search })).items.map((entry) => entry.id);
		expect(await idsFor("English title")).toEqual([id]);
		expect(await idsFor("한국어 제목")).toEqual([]);
	});

	it("관계를 바꾸면 모든 언어의 작업본에서 바뀐다", async () => {
		const { client, id, draft } = await translatedPost();
		const [from, into] = client.getSnapshot().entries.filter((entry) => entry.collection === "tags");
		if (from === undefined || into === undefined) throw new Error("기본 시나리오에 태그가 둘 이상 있어야 한다");
		await client.entries.update({ id, locale: "en", fields: { title: "English title", tags: [from.id] } });
		const result = await client.entries.replaceReferences({ from_id: from.id, into_id: into.id });
		expect(result.updated_ids).toContain(id);
		expect((await draft("en")).fields).toEqual({ title: "English title", tags: [into.id] });
	});
});

describe("언어마다의 발행본", () => {
	it("한 언어를 발행하고 내려도 다른 언어의 발행본과 발행 시각은 그대로다", async () => {
		const { client, id, live, draft } = await translatedPost();
		await client.entries.publish({ ...(await reviewed(client, id)), published_at: "2026-12-01T00:00:00.000Z" });
		await client.entries.update({ id, fields: { title: "발행 뒤 고친 원문" } });
		const ko = await live("ko");
		expect(ko.fields.title).toBe("한국어 제목");
		const en = await client.entries.publish({
			...(await reviewed(client, id, "en")),
			published_at: "2026-12-05T00:00:00.000Z",
		});
		expect(en).toMatchObject({
			locale: "en",
			slug: "english",
			locales: { ko: "changed", en: "published", ja: "draft" },
		});
		expect((await draft()).published_at).toEqual(ko.published_at);
		await client.entries.update({ id, locale: "en", fields: { title: "Edited" } });
		expect((await live("en")).fields.title).toBe("English title");
		expect((await draft("en")).locales).toMatchObject({ ko: "changed", en: "changed" });
		await client.entries.unpublish(await reviewed(client, id, "en"));
		expect(await codeOf(live("en"))).toBe("NOT_FOUND");
		expect((await draft("en")).published_at).toBeNull();
		expect(await live("ko")).toMatchObject({ slug: ko.slug, fields: ko.fields, published_at: ko.published_at });
	});

	it("글 id만 적은 발행본은 원문 언어의 것이고, 번역 언어를 발행하고 내려도 남는다", async () => {
		const client = createMemoryClient();
		const post = posts().find((entry) => entry.locales.ko === "changed") ?? aPost();
		const snapshot = client.getSnapshot().publishedSnapshots[post.id];
		const live = (locale: string) => client.entries.get({ id: post.id, locale, draft: false });
		const locale = Object.hasOwn(post.locales, "en") ? "ja" : "en";
		await client.entries.addLocale({ id: post.id, locale, slug: "other", fields: { title: "Other" } });
		await client.entries.publish(await reviewed(client, post.id, locale));
		expect((await live(locale)).fields).toEqual({ title: "Other" });
		await client.entries.unpublish(await reviewed(client, post.id, locale));
		expect((await live("ko")).body).toEqual(snapshot?.body);
		await client.entries.setSourceLocale({ id: post.id, locale });
		expect((await live("ko")).body).toEqual(snapshot?.body);
		expect(await codeOf(live(locale))).toBe("NOT_FOUND");
	});

	it("발행 전 검사는 발행할 언어의 값과 그 언어에서 발행된 주소로 한다", async () => {
		const { client, id } = await translatedPost();
		expect(await codeOf(client.entries.publish(await reviewed(client, id, "ja")))).toBe("BAD_REQUEST");
		await client.entries.publish(await reviewed(client, id, "en"));
		await client.entries.update({ id, locale: "en", slug: "moved" });
		const fields = { title: "다른 글" };
		const other = await client.entries.create({ collection: "posts", locale: "ko", slug: "english", fields });
		expect((await client.entries.publish(await reviewed(client, other.id))).locales.ko).toBe("published");
		await client.entries.addLocale({ id: other.id, locale: "en", fields });
		expect(await codeOf(client.entries.publish(await reviewed(client, other.id, "en")))).toBe("CONFLICT");
	});
});

it("ADM-API-43 발행과 발행 취소의 메모리 대역도 실제 글과 같은 버전 확인을 한다", async () => {
	const { client, id, draft, live } = await translatedPost();
	const beforeDraft = await draft("en");
	const review = await reviewed(client, id, "en");
	const first = await client.entries.publish({ ...review, published_at: "2026-12-01T00:00:00.000Z" });
	const published = await draft("en");
	const down = await client.entries.unpublish(publicationReview(published));
	// ADM-API-43.1
	expect({
		draft: beforeDraft.version,
		live: published.published_version,
		distinct: beforeDraft.version !== published.published_version,
	}).toEqual({
		draft: expect.stringMatching(/^v1:[1-9]\d*:[1-9]\d*$/),
		live: expect.stringMatching(/^v1:[1-9]\d*:[1-9]\d*$/),
		distinct: true,
	});
	// ADM-API-43.1
	expect({ first, published, down, ko: await draft("ko"), enPublicAfter: await codeOf(live("en")) }).toMatchObject({
		first: {
			locale: "en",
			updated_at: beforeDraft.updated_at,
			published_updated_at: beforeDraft.updated_at,
			version: published.published_version,
			published_version: published.published_version,
		},
		published: {
			version: beforeDraft.version,
			updated_at: beforeDraft.updated_at,
			published_updated_at: beforeDraft.updated_at,
			published_at: "2026-12-01T00:00:00.000Z",
		},
		down: {
			version: beforeDraft.version,
			published_version: null,
			updated_at: beforeDraft.updated_at,
			published_updated_at: null,
			published_at: null,
		},
		ko: { locale: "ko", published_at: null, published_updated_at: null },
		enPublicAfter: "NOT_FOUND",
	});
	await client.entries.publish(publicationReview(down));
	const active = await reviewed(client, id, "en");
	const { expected_published_version: publicVersion } = active;
	if (!publicVersion) throw new Error("발행한 영어 글이 있어야 한다");
	const { locale: _locale, ...missingLocale } = active;
	const { expected_version: _draft, ...missingDraft } = active;
	const { expected_published_version: _published, ...missingPublic } = active;
	const invalid = [
		missingLocale,
		missingDraft,
		missingPublic,
		{ ...active, locale: "" },
		{ ...active, expected_version: "잘못된 버전" },
		{
			...active,
			expected_published_version: { updated_at: beforeDraft.updated_at, published_at: beforeDraft.updated_at },
		},
		{ ...active, expected_published_version: "v1:01:2" },
		{ ...active, expected_updated_at: beforeDraft.updated_at },
		{ ...active, expected_published: null },
		{ ...missingDraft, expected_updated_at: beforeDraft.updated_at },
		{ ...missingPublic, expected_published: null },
	];
	const old = "v1:9007199254740993:9007199254740994";
	const stale = [
		{ ...active, expected_version: old },
		{ ...active, expected_published_version: null },
		{ ...active, expected_published_version: old },
	];
	const unchanged: boolean[] = [];
	async function rejectAll(inputs: unknown[]) {
		const codes: string[] = [];
		for (const operation of ["publish", "unpublish"] as const) {
			for (const input of inputs) {
				const before = client.getSnapshot();
				codes.push(await codeOf(client.entries[operation](input as In<"entries", "unpublish">)));
				unchanged.push(client.getSnapshot() === before);
			}
		}
		return codes;
	}
	// ADM-API-43.2
	expect(await rejectAll(invalid)).toEqual(Array(invalid.length * 2).fill("BAD_REQUEST"));
	// ADM-API-43.3
	expect(await rejectAll(stale)).toEqual(Array(stale.length * 2).fill("CONFLICT"));
	// ADM-API-43.4
	expect(unchanged).toEqual(Array((invalid.length + stale.length) * 2).fill(true));
});

it("회귀: 메모리 업데이트도 구형 보호 키를 새 키 없이 또는 함께 보내면 저장하지 않는다", async () => {
	const { client, id, draft } = await translatedPost();
	const before = await draft("en");
	const request = { id, locale: "en", fields: { title: "잘못 저장된 제목" } };
	const bad = [
		{ ...request, expected_updated_at: before.updated_at },
		{ ...request, expected_version: before.version, expected_updated_at: before.updated_at },
		{ ...request, expected_published: null },
		{ ...request, expected_version: before.version, expected_published: null },
	];
	const rejected: { code: string; unchanged: boolean }[] = [];
	for (const input of bad) {
		const snapshot = client.getSnapshot();
		const code = await codeOf(client.entries.update(input as In<"entries", "update">));
		rejected.push({ code, unchanged: client.getSnapshot() === snapshot });
	}
	expect(rejected).toEqual(Array(bad.length).fill({ code: "BAD_REQUEST", unchanged: true }));
});

it("회귀: 호환 스키마 변경은 버전을 유지하고 필드 제거의 세대 변경은 날짜와 별개로 이전 작업본을 거절한다", async () => {
	const { client, id, draft } = await translatedPost();
	const initial = await draft("en");
	const schema = structuredClone(await client.schema.get());
	schema.collections.posts.fields.optional = { type: "text", max: 50 };
	await client.schema.update({ collections: schema.collections });
	const compatible = await draft("en");
	schema.collections.posts.fields.optional = { type: "text", max: 20 };
	await client.schema.update({ collections: schema.collections });
	const validation = await draft("en");
	delete schema.collections.posts.fields.optional;
	await client.schema.update({ collections: schema.collections });
	const incompatible = await draft("en");
	const failed = await codeOf(
		client.entries.update({ id, locale: "en", expected_version: initial.version, slug: "new-slug" }),
	);
	expect({
		compatible: compatible.version,
		validation: validation.version,
		changed: incompatible.version !== initial.version,
		date: incompatible.updated_at,
		failed,
		after: await draft("en"),
	}).toEqual({
		compatible: initial.version,
		validation: initial.version,
		changed: true,
		date: initial.updated_at,
		failed: "CONFLICT",
		after: incompatible,
	});
});

it("회귀: 발행 시각만 바꾸거나 언어를 삭제 후 다시 만들 때 메모리 버전을 재사용하지 않는다", async () => {
	const { client, id, draft } = await translatedPost();
	const work = await draft("en");
	const first = await client.entries.publish({ ...publicationReview(work), published_at: "2027-01-01T00:00:00.000Z" });
	const current = await draft("en");
	const same = await client.entries.publish(publicationReview(current));
	const redated = await client.entries.publish({
		...publicationReview(current),
		published_at: "2027-01-02T00:00:00.000Z",
	});
	const redatedDraft = await draft("en");
	await client.entries.removeLocale({ id, locale: "en" });
	const recreated = await client.entries.addLocale({ id, locale: "en", fields: { title: "다시 만든 번역" } });
	const stale = await codeOf(
		client.entries.update({ id, locale: "en", expected_version: work.version, fields: { title: "이전 제목" } }),
	);
	expect({
		same: same.version,
		newLive: redated.version !== first.version,
		work: redatedDraft.version,
		date: redatedDraft.updated_at,
		newDraft: recreated.version !== work.version,
		stale,
		liveAfter: recreated.published_version,
	}).toEqual({
		same: first.version,
		newLive: true,
		work: work.version,
		date: work.updated_at,
		newDraft: true,
		stale: "CONFLICT",
		liveAfter: null,
	});
});

describe("글의 언어 더하기 · 빼기 · 원문 바꾸기", () => {
	it("언어를 더할 때 슬러그를 생략하면 원문의 것을 쓰고, 필드와 본문은 비어 있다", async () => {
		const { client, ja } = await translatedPost();
		expect(ja).toMatchObject({ locale: "ja", slug: "source", fields: {}, published_at: null });
		expect(Object.hasOwn(ja, "body")).toBe(false);
		const tag = await client.entries.create({
			collection: "tags",
			locale: "ko",
			slug: "새-태그",
			fields: { name: "새" },
		});
		const en = await client.entries.addLocale({ id: tag.id, locale: "en", slug: null });
		expect(en).toMatchObject({ slug: null, fields: {} });
		expect(Object.hasOwn(en, "body")).toBe(false);
	});

	it("스키마에 없는 언어, 같은 언어에서 겹치는 슬러그, 휴지통의 글에는 언어를 더하지 못한다", async () => {
		const { client, id } = await translatedPost();
		expect(await codeOf(client.entries.addLocale({ id, locale: "xx" }))).toBe("BAD_REQUEST");
		const other = aPost().id;
		expect(await codeOf(client.entries.addLocale({ id: other, locale: "en", slug: "english" }))).toBe("CONFLICT");
		expect((await client.entries.get({ id: other })).locales).toEqual(aPost().locales);
		await client.trash.move({ id });
		expect(await codeOf(client.entries.addLocale({ id, locale: "de" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.entries.removeLocale({ id, locale: "en" }))).toBe("NOT_FOUND");
		expect(await codeOf(client.entries.setSourceLocale({ id, locale: "en" }))).toBe("NOT_FOUND");
	});

	it("언어를 지우면 작업본 · 발행본 · 확인 기록도 지워져, 다시 더하면 처음부터다", async () => {
		const { client, id, live, draft } = await translatedPost();
		await client.entries.publish(await reviewed(client, id, "en"));
		await client.translationStatus.update({ id, locale: "en", fields: { title: true } });
		expect(client.getSnapshot().publishedSnapshots).toHaveProperty([`${id}:en`]);
		await client.entries.removeLocale({ id, locale: "en" });
		expect(client.getSnapshot().publishedSnapshots).not.toHaveProperty([`${id}:en`]);
		expect(await codeOf(draft("en"))).toBe("NOT_FOUND");
		expect((await draft()).locales).toEqual({ ko: "draft", ja: "draft" });
		await client.entries.addLocale({ id, locale: "en" });
		expect(await draft("en")).toMatchObject({ slug: "source", fields: {}, locales: { en: "draft" } });
		expect(await codeOf(live("en"))).toBe("NOT_FOUND");
		expect((await client.translationStatus.get({ id, locale: "en" })).fields.title).toEqual({ status: "unseen" });
	});

	it("원문 언어를 바꿔도 언어마다의 값과 고친 시각은 그대로이고, 그 글의 확인 기록만 모두 빈다", async () => {
		const { client, id, source, en, draft } = await translatedPost();
		for (const locale of ["en", "ja"]) {
			await client.translationStatus.update({ id, locale, fields: { title: true } });
		}
		const changed = await client.entries.setSourceLocale({ id, locale: "en" });
		expect(changed).toEqual({ ...en, source_locale: "en", locales: changed.locales });
		expect(await draft()).toEqual(changed);
		expect(await draft("ko")).toMatchObject({
			source_locale: "en",
			slug: source.slug,
			fields: source.fields,
			updated_at: source.updated_at,
		});
		const counts = await client.translationStatus.list({ id });
		expect(counts.map((row) => [row.locale, row.outdated_count, row.unseen_count])).toEqual([
			["ko", 0, 6],
			["ja", 0, 6],
		]);
	});

	it("이미 원문인 언어로 바꾸면 확인 기록을 둔다", async () => {
		const { client, id } = await translatedPost();
		await client.translationStatus.update({ id, locale: "en", fields: { title: true } });
		expect(await client.entries.setSourceLocale({ id, locale: "ko" })).toMatchObject({
			locale: "ko",
			source_locale: "ko",
		});
		expect((await client.translationStatus.get({ id, locale: "en" })).fields.title?.status).toBe("seen");
	});
});

describe("번역 상태", () => {
	it("확인하기 전에는 모든 필드와, 컨테이너가 아닌 원문 블록이 읽는 순서로 미확인이다", async () => {
		const { client, id } = await translatedPost();
		const unseen = { status: "unseen" };
		expect(await client.translationStatus.get({ id, locale: "en" })).toEqual({
			id,
			collection: "posts",
			locale: "en",
			source_locale: "ko",
			fields: { title: unseen, summary: unseen, cover: unseen, tags: unseen },
			blocks: [
				{ id: "k1", ...unseen },
				{ id: "k2", ...unseen },
			],
			removed_blocks: [],
		});
	});

	it("확인한 필드와 블록은 원문이 그대로면 확인 완료, 원문이 바뀌면 확인한 때의 값과 함께 원문 변경이다", async () => {
		const { client, id, en, draft } = await translatedPost();
		const seen = await client.translationStatus.update({
			id,
			locale: "en",
			fields: { title: true, summary: true, cover: true },
			blocks: { k1: { link: "e1" }, k2: { exclude: true } },
		});
		expect(seen.fields.cover).toEqual({ status: "seen", seen_value: null });
		expect(seen.blocks).toEqual([
			{ id: "k1", status: "seen", link: "e1", seen_value: paragraph("k1", "첫 문단") },
			{ id: "k2", status: "seen", exclude: true, seen_value: paragraph("k2", "인용") },
		]);
		expect(await draft("en")).toEqual(en);
		const body = { blocks: [paragraph("k1", "고친 문단"), paragraph("k2", "인용")] };
		await client.entries.update({ id, fields: { title: "고친 제목", summary: "한국어 요약" }, body });
		const status = await client.translationStatus.get({ id, locale: "en" });
		expect(status.fields).toMatchObject({
			title: { status: "outdated", seen_value: "한국어 제목" },
			summary: { status: "seen" },
			tags: { status: "unseen" },
		});
		expect(status.blocks.map((block) => block.status)).toEqual(["outdated", "seen"]);
		expect(status.blocks[0]?.seen_value).toEqual(paragraph("k1", "첫 문단"));
	});

	it("다시 확인하면 지금 원문으로 확인 완료가 되고, null이면 그 기록만 지워진다", async () => {
		const { client, id } = await translatedPost();
		const blocks = { k1: { link: "e1" }, k2: { link: "e2" } };
		await client.translationStatus.update({ id, locale: "en", fields: { title: true, summary: true }, blocks });
		await client.entries.update({ id, fields: { title: "고친 제목", summary: "한국어 요약" } });
		const status = await client.translationStatus.update({
			id,
			locale: "en",
			fields: { title: true, summary: null },
			blocks: { k1: null },
		});
		expect(status.fields).toMatchObject({
			title: { status: "seen", seen_value: "고친 제목" },
			summary: { status: "unseen" },
		});
		expect(status.blocks.map((block) => [block.status, block.link])).toEqual([
			["unseen", undefined],
			["seen", "e2"],
		]);
	});

	it("연결한 번역 블록이 지워지면 기록이 없는 것처럼 미확인이다", async () => {
		const { client, id } = await translatedPost();
		await client.translationStatus.update({ id, locale: "en", blocks: { k1: { link: "e1" }, k2: { link: "e2" } } });
		await client.entries.update({ id, locale: "en", body: { blocks: [paragraph("e2", "Quote")] } });
		const { blocks } = await client.translationStatus.get({ id, locale: "en" });
		expect(blocks).toEqual([{ id: "k1", status: "unseen" }, expect.objectContaining({ id: "k2", status: "seen" })]);
	});

	it("원문 블록이 지워져도 연결한 번역 블록이 남으면 삭제된 원문으로 알리고 원문 변경으로 세며, 지우거나 다시 이으면 사라진다", async () => {
		const { client, id } = await translatedPost();
		await client.translationStatus.update({ id, locale: "en", blocks: { k1: { link: "e1" }, k2: { link: "e2" } } });
		await client.entries.update({ id, body: { blocks: [paragraph("k1", "첫 문단"), paragraph("k3", "새 문단")] } });
		const removed = [{ id: "k2", link: "e2", seen_value: paragraph("k2", "인용") }];
		expect((await client.translationStatus.get({ id, locale: "en" })).removed_blocks).toEqual(removed);
		expect((await client.translationStatus.list({ id, locale: "en" }))[0]?.outdated_count).toBe(1);
		const relinked = await client.translationStatus.update({ id, locale: "en", blocks: { k3: { link: "e2" } } });
		expect([relinked.removed_blocks, client.getSnapshot().translationSeen[id]?.en?.blocks.k2]).toEqual([[], undefined]);
		// 기록이 사라진 지운 원문 블록은 더는 지울 기록도 없다.
		expect(await codeOf(client.translationStatus.update({ id, locale: "en", blocks: { k2: null } }))).toBe(
			"BAD_REQUEST",
		);
	});

	it("같은 요청에서 남은 번역 블록을 다른 원문과 이으면서 그 삭제된 원문 기록을 지워도 거절하지 않는다", async () => {
		const { client, id } = await translatedPost();
		await client.translationStatus.update({ id, locale: "en", blocks: { k1: { link: "e1" }, k2: { link: "e2" } } });
		await client.entries.update({ id, body: { blocks: [paragraph("k1", "첫 문단"), paragraph("k3", "새 문단")] } });
		const status = await client.translationStatus.update({
			id,
			locale: "en",
			blocks: { k3: { link: "e2" }, k2: null },
		});
		expect([status.removed_blocks, status.blocks.map((block) => [block.id, block.status, block.link])]).toEqual([
			[],
			[
				["k1", "seen", "e1"],
				["k3", "seen", "e2"],
			],
		]);
	});

	it("목록은 조건에 맞는 번역 언어마다 원문 변경과 미확인 항목을 센다", async () => {
		const { client, id } = await translatedPost();
		await client.translationStatus.update({
			id,
			locale: "en",
			fields: { title: true },
			blocks: { k1: { link: "e1" } },
		});
		await client.entries.update({ id, fields: { title: "고친 제목" } });
		const base = { id, collection: "posts", source_locale: "ko" };
		const en = { ...base, locale: "en", outdated_count: 1, unseen_count: 4 };
		const ja = { ...base, locale: "ja", outdated_count: 0, unseen_count: 6 };
		expect(await client.translationStatus.list({ id })).toEqual([en, ja]);
		expect(await client.translationStatus.list({ id, locale: "en" })).toEqual([en]);
		expect(await client.translationStatus.list({ id, collection: "tags" })).toEqual([]);
		const rows = await client.translationStatus.list({ collection: "tags", locale: "en" });
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.every((row) => row.collection === "tags" && row.locale === "en")).toBe(true);
		expect(await codeOf(client.translationStatus.list({ collection: "없음" }))).toBe("BAD_REQUEST");
		await client.trash.move({ id });
		expect(await client.translationStatus.list({ id })).toEqual([]);
	});

	it("원문 언어는 BAD_REQUEST, 글에 없는 언어와 휴지통의 글은 NOT_FOUND다", async () => {
		const { client, id } = await translatedPost();
		const { get, update } = client.translationStatus;
		for (const call of [get, update]) {
			expect(await codeOf(call({ id, locale: "ko" }))).toBe("BAD_REQUEST");
			expect(await codeOf(call({ id, locale: "de" }))).toBe("NOT_FOUND");
		}
		await client.trash.move({ id });
		for (const call of [get, update]) expect(await codeOf(call({ id, locale: "en" }))).toBe("NOT_FOUND");
	});

	it("없는 필드 · 원문 블록 · 번역 블록이나 컨테이너가 하나라도 있으면 요청 전체를 거절한다", async () => {
		const { client, id } = await translatedPost();
		const before = client.getSnapshot();
		const changes: Omit<In<"translationStatus", "update">, "id" | "locale">[] = [
			{ fields: { title: true, 없음: true } },
			{ fields: { title: true }, blocks: { 없음: { exclude: true } } },
			{ fields: { title: true }, blocks: { kq: { exclude: true } } },
			{ fields: { title: true }, blocks: { k1: { link: "없음" } } },
		];
		for (const change of changes) {
			expect(await codeOf(client.translationStatus.update({ id, locale: "en", ...change }))).toBe("BAD_REQUEST");
		}
		expect(client.getSnapshot()).toBe(before);
	});
});

// 실행할 것이 없는 타입 검사다. `HttpClient<Monti>`가 `AdminClient`에 대입되지 않으면 `tsc`가 여기서 멈춘다.
expectTypeOf<HttpClient<Monti>>().toExtend<AdminClient>();

describe("응답 JSON 직렬화", () => {
	it("중첩 bigint는 문자열로 바꾸고 순환 참조는 끊어 직렬화한다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const shared = { tag: "공유" };
		const cyclic: Record<string, unknown> = { count: 42n, a: shared, b: shared };
		cyclic.self = cyclic;
		const updated = await client.entries.update({
			id: post.id,
			fields: { ...post.fields, extra: cyclic },
		});
		if (Array.isArray(updated)) throw new Error("글 하나를 고치면 글 하나가 돌아와야 한다");
		expect(updated.fields.extra).toEqual({ count: "42", a: { tag: "공유" }, b: { tag: "공유" } });
	});

	it("응답 직렬화가 실패하면 메모리 저장소 상태를 바꾸지 않는다", async () => {
		const client = createMemoryClient();
		const post = aPost();
		const before = client.getSnapshot();
		const bad = {
			toJSON() {
				throw new Error("직렬화 실패");
			},
		};
		await expect(client.entries.update({ id: post.id, fields: { ...post.fields, bad } })).rejects.toThrow(
			"직렬화 실패",
		);
		expect(client.getSnapshot()).toBe(before);
	});
});

describe("AdminCall · 플러그인 핸들러 · dryRun · signal", () => {
	it("플러그인 핸들러를 새 리소스와 기존 코어 리소스 모두에 액션 단위로 병합하고 중복 등록은 CONFLICT로 거절한다", async () => {
		const client = createMemoryClient({
			pluginHandlers: {
				inbox: {
					list: { kind: "read", handle: () => ({ out: [{ id: "m1", read: false }] }) },
					archive: { kind: "write", handle: (_state, input) => ({ out: { archived: (input as { id: string }).id } }) },
				},
				entries: {
					customAction: { kind: "write", handle: (_state, input) => ({ out: { ok: true, input } }) },
				},
			},
		});
		expect(await client.call({ resource: "inbox", action: "list" })).toEqual([{ id: "m1", read: false }]);
		expect(await client.call({ resource: "entries", action: "customAction" }, { tag: "x" })).toEqual({
			ok: true,
			input: { tag: "x" },
		});
		expect(() =>
			createMemoryClient({
				pluginHandlers: {
					entries: {
						list: { kind: "read", handle: () => ({ out: [] }) },
					},
				},
			}),
		).toThrow(AdminClientError);
	});

	it("dryRun은 쓰기 작업의 저장소·업로드 티켓·세션·인플레이스 변이를 격리하고 읽기·외부 효과·미지원 클라이언트는 거절한다", async () => {
		const client = createMemoryClient({
			delayMs: { "entries.create": 50 },
			pluginHandlers: {
				inbox: {
					mutateInPlace: {
						kind: "write",
						handle: (state) => {
							state.siteName = "변조됨";
							return { out: { ok: true } };
						},
					},
				},
			},
		});
		const before = structuredClone(client.getSnapshot());
		const ticket = await client.media.startUpload({ mime_type: "image/png", size: 120 });
		const dryMedia = await client.call(
			{ resource: "media", action: "create" },
			{ key: ticket.key, filename: "dry.png" },
			{ dryRun: true },
		);
		expect(dryMedia).toMatchObject({ key: ticket.key, filename: "dry.png" });
		expect(client.getSnapshot()).toEqual(before);

		// 핸들러가 state를 제자리 변경해도 dryRun은 실제 저장소를 건드리지 않는다.
		await client.call({ resource: "inbox", action: "mutateInPlace" }, undefined, { dryRun: true });
		expect(client.getSnapshot().siteName).toBe(before.siteName);

		// 지연 중 옵션 객체의 dryRun을 false로 바꿔도 시작 시점 옵션으로 격리된다.
		vi.useFakeTimers();
		const mutableOpts = { dryRun: true };
		const pendingCreate = client.call(
			{ resource: "entries", action: "create" },
			{ collection: "posts", locale: "ko", fields: { title: "지연 시험" } },
			mutableOpts,
		);
		mutableOpts.dryRun = false;
		await vi.advanceTimersByTimeAsync(60);
		await pendingCreate;
		expect(client.getSnapshot().entries.length).toBe(before.entries.length);
		vi.useRealTimers();

		// 시험 실행이 업로드 티켓을 소비하지 않아 실제 등록이 그대로 성공한다.
		const created = await client.media.create({ key: ticket.key, filename: "dry.png" });
		expect(created.key).toBe(ticket.key);

		// 세션 쓰기 시험 실행도 signedIn 상태를 바꾸지 않는다.
		await client.call({ resource: "session", action: "delete" }, undefined, { dryRun: true });
		expect((await client.session.get()).admin).not.toBeNull();

		// 읽기(`entries.list`, `keys.check`) 및 외부 효과(`media.startUpload`)의 dryRun은 거절한다.
		expect(await codeOf(client.call({ resource: "entries", action: "list" }, {}, { dryRun: true }))).toBe(
			"BAD_REQUEST",
		);
		expect(
			await codeOf(
				client.call({ resource: "keys", action: "check" }, { service: "openai", secret: "k" }, { dryRun: true }),
			),
		).toBe("BAD_REQUEST");
		expect(
			await codeOf(
				client.call(
					{ resource: "media", action: "startUpload" },
					{ mime_type: "image/png", size: 10 },
					{ dryRun: true },
				),
			),
		).toBe("BAD_REQUEST");

		// `.call`이 없는 일반 AdminClient 어댑터에서는 dryRun을 실행 전에 거절한다.
		const { call: _omitted, ...plainClient } = client;
		expect(
			await codeOf(adminCallOf(plainClient)({ resource: "config", action: "update" }, { name: "x" }, { dryRun: true })),
		).toBe("BAD_REQUEST");
	});

	it("signal 취소는 지연 중·failOn 중·abort(null) 모두 저장소를 바꾸지 않고 UNAUTHORIZED 사유여도 세션 만료로 오인하지 않는다", async () => {
		vi.useFakeTimers();
		const client = createMemoryClient({ delayMs: 200 });
		const before = client.getSnapshot();
		const controller = new AbortController();
		const reason = new DOMException("사용자 취소", "AbortError");
		const pending = client.call(
			{ resource: "entries", action: "create" },
			{ collection: "posts", locale: "ko", fields: { title: "취소됨" } },
			{ signal: controller.signal },
		);
		vi.advanceTimersByTime(50);
		controller.abort(reason);
		await expect(pending).rejects.toBe(reason);
		expect(client.getSnapshot()).toBe(before);
		vi.useRealTimers();

		// abort(null)과 abort(NaN)도 원래 사유를 잃지 않고 그대로 던진다.
		const nullController = new AbortController();
		nullController.abort(null);
		await expect(
			client.call({ resource: "entries", action: "list" }, {}, { signal: nullController.signal }),
		).rejects.toBe(null);

		const nanController = new AbortController();
		nanController.abort(Number.NaN);
		const nanObserved = observeAdminCall(async () => {
			throw Number.NaN;
		});
		const nanCaught = await nanObserved({ resource: "inbox", action: "list" }, undefined, {
			signal: nanController.signal,
		}).catch((error: unknown) => error);
		expect(Object.is(nanCaught, Number.NaN)).toBe(true);

		// `.call` 없는 fallback 클라이언트도 이미 취소된 신호면 실제 쓰기를 실행하지 않고 즉시 거절한다.
		const { call: _omittedCall, ...plainForAbort } = client;
		const beforeAbort = client.getSnapshot();
		await expect(
			adminCallOf(plainForAbort)(
				{ resource: "config", action: "update" },
				{ name: "실행 금지" },
				{ signal: nullController.signal },
			),
		).rejects.toBe(null);
		expect(client.getSnapshot()).toBe(beforeAbort);

		// failOn에서 신호를 취소하면 커밋하지 않는다.
		const midController = new AbortController();
		const midClient = createMemoryClient({
			failOn: {
				"config.update": () => {
					midController.abort(reason);
					return undefined;
				},
			},
		});
		const midBefore = midClient.getSnapshot();
		await expect(
			midClient.call({ resource: "config", action: "update" }, { name: "안 됨" }, { signal: midController.signal }),
		).rejects.toBe(reason);
		expect(midClient.getSnapshot()).toBe(midBefore);

		// 취소 사유가 UNAUTHORIZED AdminClientError여도 onUnauthorized를 호출하지 않는다.
		const onUnauthorized = vi.fn();
		const authAbort = new AbortController();
		const authReason = new AdminClientError("UNAUTHORIZED", "취소 사유");
		authAbort.abort(authReason);
		const observed = observeAdminCall(async () => {
			throw authReason;
		}, onUnauthorized);
		await expect(observed({ resource: "inbox", action: "list" }, undefined, { signal: authAbort.signal })).rejects.toBe(
			authReason,
		);
		expect(onUnauthorized).not.toHaveBeenCalled();
	});
});
