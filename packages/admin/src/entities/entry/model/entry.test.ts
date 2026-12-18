import { describe, expect, it } from "vitest";
import { fixturesOf } from "../../../fixtures/scenarios.ts";
import { blankEntry, entryHasPublished, NEW_ENTRY, titleFieldKey, titleOf } from "./entry.ts";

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

	it("어느 언어든 발행됨이나 바뀜이면 발행본이 있다고 본다", () => {
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "published" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "changed", en: "draft" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "draft" } })).toBe(false);
	});

	it("컬렉션의 제목 필드 키를 스키마에서 고른다", () => {
		expect(titleFieldKey(fixtures, "posts")).toBe("title");
		expect(titleFieldKey(fixtures, "tags")).toBe("name");
		expect(titleFieldKey(fixtures, "없는-컬렉션")).toBe("title");
		const text = { type: "text" as const, label: "글" };
		const both = { locales: ["ko"], collections: { both: { label: "둘 다", fields: { name: text, title: text } } } };
		expect(titleFieldKey({ schema: both }, "both")).toBe("title");
	});

	it("새 글은 받은 언어의 초안이고 그 컬렉션의 템플릿 · 폴더를 그대로 시작한다", () => {
		const template = fixtures.templates.find((item) => item.collection === "posts");
		if (template === undefined) throw new Error("기본 시나리오에 글 템플릿이 있어야 한다");
		const entry = blankEntry("posts", "en", template, "folder-1");
		expect(entry).toMatchObject({ id: NEW_ENTRY, collection: "posts", folder_id: "folder-1", slug: null });
		expect([entry.locale, entry.source_locale, entry.locales]).toEqual(["en", "en", { en: "draft" }]);
		expect(entry.body).toBe(template.content);

		const empty = blankEntry("posts", "ko");
		const otherCollection = blankEntry("tags", "ko", template);
		expect(empty.folder_id).toBeNull();
		expect(empty.body?.blocks).toEqual([{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }]);
		expect(otherCollection.body).toEqual(empty.body);
	});
});
