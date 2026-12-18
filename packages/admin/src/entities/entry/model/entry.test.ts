import { describe, expect, it } from "vitest";
import { fixturesOf } from "../../../fixtures/scenarios.ts";
import {
	blankEntry,
	entryHasPublished,
	NEW_ENTRY,
	relationNames,
	statusOf,
	titleFieldKey,
	titleOf,
	validateEntryForPublish,
} from "./entry.ts";

const fixtures = fixturesOf("default");
const posts = fixtures.entries.filter((entry) => entry.collection === "posts");
const [first, second] = posts;
if (first === undefined || second === undefined) throw new Error("기본 시나리오에 글이 두 편 이상 있어야 한다");

describe("글 한 편", () => {
	it("제목은 title, 없으면 name, 둘 다 없으면 빈 글자다", () => {
		expect(titleOf({ ...first, fields: { title: "제목", name: "이름" } })).toBe("제목");
		expect(titleOf({ ...first, fields: { name: "이름" } })).toBe("이름");
		expect(titleOf({ ...first, fields: {} })).toBe("");
	});

	it("발행 상태는 원문 언어의 상태이고, 없으면 초안이다", () => {
		expect(statusOf({ ...first, source_locale: "ko", locales: { ko: "changed", en: "draft" } })).toBe("changed");
		expect(statusOf({ ...first, source_locale: "ja", locales: { ko: "published" } })).toBe("draft");
	});

	it("어느 언어든 발행됨이나 바뀜이면 발행본이 있다고 본다", () => {
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "published" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "changed", en: "draft" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "draft" } })).toBe(false);
	});

	it("컬렉션의 제목 필드 키를 스키마에서 고른다", () => {
		expect(titleFieldKey(fixtures, "posts")).toBe("title");
		expect(titleFieldKey(fixtures, "tags")).toBe("name");
		expect(titleFieldKey(fixtures, "없는-컬렉션")).toBe("title");
	});

	it("발행 전 검증은 빈 제목과 같은 컬렉션 안의 겹치는 주소를 원인으로 돌려준다", () => {
		expect(validateEntryForPublish(fixtures, { ...first, fields: { ...first.fields, title: "  " } })).toBe("title");
		expect(validateEntryForPublish(fixtures, { ...first, slug: second.slug })).toBe("slug");
		expect(validateEntryForPublish(fixtures, { ...first, slug: second.slug, collection: "tags" })).toBeNull();
		expect(validateEntryForPublish(fixtures, first)).toBeNull();
	});

	it("관계 칸의 id를 그 글의 제목으로 바꾸고 찾지 못한 id는 버린다", () => {
		expect(relationNames(fixtures, [first.id, "없음", second.id])).toEqual([titleOf(first), titleOf(second)]);
		expect(relationNames(fixtures, first.id)).toEqual([titleOf(first)]);
		expect(relationNames(fixtures, null)).toEqual([]);
	});

	it("새 글은 첫 콘텐츠 언어의 초안이고 템플릿 · 폴더를 그대로 시작한다", () => {
		const template = fixtures.templates.find((item) => item.collection === "posts");
		if (template === undefined) throw new Error("기본 시나리오에 글 템플릿이 있어야 한다");
		const entry = blankEntry(fixtures, "posts", template.id, "folder-1");
		expect(entry).toMatchObject({ id: NEW_ENTRY, collection: "posts", folder_id: "folder-1", slug: null });
		expect(entry.locales).toEqual({ [fixtures.schema.locales[0] ?? "ko"]: "draft" });
		expect(entry.body).toBe(template.content);

		const empty = blankEntry(fixtures, "posts");
		expect(empty.folder_id).toBeNull();
		expect(empty.body?.blocks).toEqual([{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }]);
	});
});
