import { describe, expect, it } from "vitest";
import { CoreError } from "../types.ts";
import { fixtureCore } from "./core.ts";
import { FIXTURE_ADMIN } from "./scenarios.ts";

const codeOf = (promise: Promise<unknown>) =>
	promise.then(
		() => "resolved",
		(error: unknown) => (error instanceof CoreError ? error.code : String(error)),
	);

describe("fixtureCore: entries.list", () => {
	it("기본은 발행본, 50개 페이지와 자르기 전 total을 돌려준다", async () => {
		const core = fixtureCore("extreme");
		const page = await core.entries.list({ collection: "posts" });
		const drafts = await core.entries.list({ collection: "posts", status: "draft" });
		expect(page.items).toHaveLength(50);
		expect(drafts.total).toBe(1000);
		expect(page.total).toBeLessThan(drafts.total);
		expect(page.items.every((entry) => entry.locales[entry.locale] === "published")).toBe(true);
	});

	it("limit · offset으로 자르고, limit은 1–200만 받는다", async () => {
		const core = fixtureCore("extreme");
		const all = await core.entries.list({ collection: "posts", status: "draft", limit: 200 });
		const second = await core.entries.list({ collection: "posts", status: "draft", limit: 10, offset: 10 });
		const last = await core.entries.list({ collection: "posts", status: "draft", limit: 200, offset: 990 });
		expect(second.items.map((entry) => entry.id)).toEqual(all.items.slice(10, 20).map((entry) => entry.id));
		expect([last.items.length, last.total]).toEqual([10, 1000]);
		expect(await codeOf(core.entries.list({ limit: 201 }))).toBe("BAD_REQUEST");
		expect(await codeOf(core.entries.list({ limit: 0 }))).toBe("BAD_REQUEST");
	});

	it("정렬은 기본 updated_at 내림차순이고 sort · order를 따른다(빈 값은 마지막)", async () => {
		const core = fixtureCore("default");
		const recent = await core.entries.list({ collection: "posts", status: "draft", limit: 200 });
		const times = recent.items.map((entry) => entry.updated_at.getTime());
		expect(times).toEqual([...times].sort((a, b) => b - a));
		const bySlug = await core.entries.list({
			collection: "posts",
			status: "draft",
			sort: "slug",
			order: "asc",
			limit: 200,
		});
		const slugs = bySlug.items.map((entry) => entry.slug);
		expect(slugs.at(-1)).toBeNull();
		const filled = slugs.filter((slug): slug is string => slug !== null);
		expect(filled).toEqual([...filled].sort());
		expect(await codeOf(core.entries.list({ collection: "posts", sort: "tags" }))).toBe("BAD_REQUEST");
	});

	it("publication · locale · folder_id로 거른다", async () => {
		const core = fixtureCore("default");
		const changed = await core.entries.list({ collection: "posts", status: "draft", publication: ["changed"] });
		expect(changed.total).toBeGreaterThan(0);
		expect(changed.items.every((entry) => entry.locales[entry.locale] === "changed")).toBe(true);
		const english = await core.entries.list({ collection: "posts", status: "draft", locale: "en", limit: 1 });
		expect(english.items[0].locale).toBe("en");
		const root = await core.entries.list({ collection: "posts", status: "draft", folder_id: null, limit: 200 });
		expect(root.items.every((entry) => entry.folder_id === null)).toBe(true);
		const counted = await core.entries.list({ collection: "posts", status: "draft", limit: 1 });
		expect(counted).toMatchObject({ total: 26 });
	});

	it("search는 슬러그 · text 필드 · 본문을 대소문자 없이 찾고, search_in은 그 가운데 고른 곳만 찾는다", async () => {
		const core = fixtureCore("default");
		const byTitle = await core.entries.list({ collection: "posts", status: "draft", search: "휴지통" });
		const bySlug = await core.entries.list({ collection: "posts", status: "draft", search: "POST-12" });
		const byBody = await core.entries.list({ collection: "posts", status: "draft", search: "인용한 말" });
		const slugOnly = await core.entries.list({
			collection: "posts",
			status: "draft",
			search: "휴지통",
			search_in: ["slug"],
		});
		expect([byTitle.total, bySlug.total, byBody.total, slugOnly.total]).toEqual([1, 1, 1, 0]);
		expect(await codeOf(core.entries.list({ search_in: ["slug"] }))).toBe("BAD_REQUEST");
		expect(await codeOf(core.entries.list({ collection: "posts", search: "a", search_in: ["featured"] }))).toBe(
			"BAD_REQUEST",
		);
	});

	it("where는 eq · in · from · to · empty를 모두 만족하는 글만 남긴다", async () => {
		const core = fixtureCore("default");
		const list = (where: Record<string, object>) =>
			core.entries.list({ collection: "posts", status: "draft", where, limit: 200 }).then((result) => result.total);
		const all = await list({});
		const featured = await list({ featured: { eq: true } });
		const notFeatured = await list({ featured: { eq: "false" } });
		expect(featured + notFeatured).toBe(all);
		const tagged = await core.entries.list({ collection: "tags", status: "draft", limit: 1 });
		expect(await list({ tags: { in: [tagged.items[0].id] } })).toBeGreaterThan(0);
		expect(await list({ summary: { empty: true } })).toBe(13);
		const from = "2026-12-10T00:00:00.000Z";
		const recent = await core.entries.list({
			collection: "posts",
			status: "draft",
			where: { updated_at: { from } },
			limit: 200,
		});
		expect(recent.items.every((entry) => entry.updated_at.getTime() >= new Date(from).getTime())).toBe(true);
		expect(await list({ updated_at: { from, to: "2026-12-10T12:00:00.000Z" } })).toBeLessThanOrEqual(recent.total);
		expect(await codeOf(core.entries.list({ where: { title: { eq: "x" } } }))).toBe("BAD_REQUEST");
		expect(await codeOf(core.entries.list({ collection: "posts", where: { tags: { eq: "x" } } }))).toBe("BAD_REQUEST");
		expect(await codeOf(core.entries.list({ collection: "posts", where: { title: { from: 1 } } }))).toBe("BAD_REQUEST");
	});

	it("휴지통의 글은 목록과 get에 보이지 않는다", async () => {
		const core = fixtureCore("default");
		const [item] = await core.trash.list();
		expect(await codeOf(core.entries.get({ id: item.id }))).toBe("NOT_FOUND");
	});
});

describe("fixtureCore: 쓰기", () => {
	it("고치면 상태가 실제로 바뀌고, 발행 뒤 고친 언어는 changed가 된다", async () => {
		const core = fixtureCore("default");
		const created = await core.entries.create({
			collection: "posts",
			locale: "ko",
			slug: "new-post",
			fields: { title: "새 글" },
		});
		expect(created.locales).toEqual({ ko: "draft" });
		await core.entries.publish({ id: created.id });
		const saved = await core.entries.get({ id: created.id, status: "draft" });
		expect(saved.locales.ko).toBe("published");
		const edited = await core.entries.update({
			id: created.id,
			fields: { title: "고친 글" },
			expected_updated_at: saved.updated_at.toISOString(),
		});
		expect("locales" in edited && edited.locales.ko).toBe("changed");
		const found = await core.entries.list({ collection: "posts", status: "draft", search: "고친 글" });
		expect(found.total).toBe(1);
	});

	it("expected_updated_at이 지금 값과 다르면 CONFLICT, 같으면 저장한다", async () => {
		const core = fixtureCore("default");
		const [entry] = (await core.entries.list({ collection: "posts", status: "draft", limit: 1 })).items;
		const stale = new Date(entry.updated_at.getTime() - 1).toISOString();
		expect(
			await codeOf(core.entries.update({ id: entry.id, fields: { title: "x" }, expected_updated_at: stale })),
		).toBe("CONFLICT");
		const fresh = entry.updated_at.toISOString();
		expect(
			await codeOf(core.entries.update({ id: entry.id, fields: { title: "x" }, expected_updated_at: fresh })),
		).toBe("resolved");
	});

	it("같은 컬렉션 · 언어의 슬러그가 겹치면 CONFLICT, 슬러그 없는 글은 발행하지 못한다", async () => {
		const core = fixtureCore("default");
		expect(await codeOf(core.entries.create({ collection: "posts", locale: "ko", slug: "post-1" }))).toBe("CONFLICT");
		const draft = await core.entries.create({ collection: "posts", locale: "ko", fields: { title: "제목" } });
		expect(await codeOf(core.entries.publish({ id: draft.id }))).toBe("BAD_REQUEST");
	});

	it("휴지통으로 보낸 것은 목록에서 빠지고, 되살리면 돌아온다", async () => {
		const core = fixtureCore("default");
		const before = await core.entries.list({ collection: "posts", status: "draft", limit: 1 });
		const id = before.items[0].id;
		await core.trash.move({ id });
		expect((await core.entries.list({ collection: "posts", status: "draft", limit: 1 })).total).toBe(before.total - 1);
		await core.trash.restore({ id });
		expect((await core.entries.list({ collection: "posts", status: "draft", limit: 1 })).total).toBe(before.total);
	});

	it("업로드는 startUpload로 받은 키를 create가 등록한다", async () => {
		const core = fixtureCore("empty");
		const ticket = await core.media.startUpload({ mime_type: "image/png", size: 1200 });
		const item = await core.media.create({ key: ticket.key, filename: "a.png" });
		expect([item.mime_type, item.size]).toEqual(["image/png", 1200]);
		expect(await codeOf(core.media.create({ key: ticket.key }))).toBe("CONFLICT");
		expect(await codeOf(core.media.create({ key: "never-issued" }))).toBe("BAD_REQUEST");
		expect((await core.media.list({ kind: "image" })).total).toBe(1);
	});
});

describe("fixtureCore: 시나리오", () => {
	it("default는 컬렉션 3개, 글 40개, 언어 4개이고 empty는 모두 0개다", async () => {
		const core = fixtureCore("default");
		const schema = await core.schema.get();
		const entries = await core.entries.list({ status: "draft", limit: 1 });
		expect([Object.keys(schema.collections).length, entries.total, schema.locales.length]).toEqual([3, 40, 4]);
		const empty = fixtureCore("empty");
		const counts = await Promise.all([
			empty.entries.list({ status: "draft", limit: 1 }).then((result) => result.total),
			empty.media.list().then((result) => result.total),
			empty.keys.list().then((keys) => keys.length),
			empty.trash.list().then((items) => items.length),
		]);
		expect(counts).toEqual([0, 0, 0, 0]);
	});

	it("extreme은 언어 18개, 글 1,000개, 키 30개, 휴지통 500개, 깊이 6의 폴더를 갖는다", async () => {
		const core = fixtureCore("extreme");
		const folders = await core.folders.list({ scope: "posts" });
		const depthOf = (id: string | null): number =>
			id === null ? 0 : 1 + depthOf(folders.find((f) => f.id === id)?.parent_id ?? null);
		const counts = [
			(await core.schema.get()).locales.length,
			(await core.entries.list({ collection: "posts", status: "draft", limit: 1 })).total,
			(await core.keys.list()).length,
			(await core.trash.list()).length,
			Math.max(...folders.map((folder) => depthOf(folder.id))),
		];
		expect(counts).toEqual([18, 1000, 30, 500, 6]);
	});

	it("errors:read는 목록 읽기가 실패하고 틀(세션 · 스키마)은 읽힌다", async () => {
		const core = fixtureCore("errors:read");
		expect(await codeOf(core.entries.list())).toContain("TypeError");
		expect((await core.session.get({ token: "" })).admin).not.toBeNull();
		expect(await codeOf(core.schema.get())).toBe("resolved");
	});

	it("errors:conflict는 읽어 둔 시각으로 저장하면 CONFLICT다", async () => {
		const core = fixtureCore("errors:conflict");
		const [entry] = (await core.entries.list({ collection: "posts", status: "draft", limit: 1 })).items;
		const saving = core.entries.update({
			id: entry.id,
			slug: "x",
			expected_updated_at: entry.updated_at.toISOString(),
		});
		expect(await codeOf(saving)).toBe("CONFLICT");
	});

	it("errors:unauthorized는 세션이 없어 UNAUTHORIZED이고, 로그인하면 읽힌다", async () => {
		const core = fixtureCore("errors:unauthorized");
		expect((await core.session.get({ token: "" })).admin).toBeNull();
		expect(await codeOf(core.entries.list())).toBe("UNAUTHORIZED");
		expect(await codeOf(core.session.create({ email: FIXTURE_ADMIN.email, password: "wrong" }))).toBe("UNAUTHORIZED");
		await core.session.create(FIXTURE_ADMIN);
		expect(await codeOf(core.entries.list())).toBe("resolved");
	});

	it("지연과 실패를 주입할 수 있다", async () => {
		const core = fixtureCore("default", {
			latency: 5,
			fail: (call) => (call.action === "get" ? new CoreError("FORBIDDEN", "막음") : undefined),
		});
		expect(await codeOf(core.schema.get())).toBe("FORBIDDEN");
		expect(await codeOf(core.keys.list())).toBe("resolved");
	});
});
