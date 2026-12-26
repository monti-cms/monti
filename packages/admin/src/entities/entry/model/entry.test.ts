import { describe, expect, it } from "vitest";
import type { Entry, Jsonified } from "../../../data/types.ts";
import { type Fixtures, fixturesOf } from "../../../fixtures/scenarios.ts";
import { blankEntry, entryHasPublished, NEW_ENTRY, titleFieldKey, titleOf } from "./entry.ts";

const fixtures = JSON.parse(JSON.stringify(fixturesOf("default"))) as Jsonified<Fixtures>;
const posts: Entry[] = fixtures.entries.filter((entry) => entry.collection === "posts");
const [first, second] = posts;
if (first === undefined || second === undefined) throw new Error("기본 시나리오에 글이 두 편 이상 있어야 한다");

describe("글 한 편", () => {
	it("제목은 스키마가 없으면 title·name 문자열을, 스키마가 있으면 대표 text 필드 값을 읽는다", () => {
		expect(titleOf({ ...first, fields: { title: "제목", name: "이름" } }, undefined)).toBe("제목");
		expect(titleOf({ ...first, fields: { name: "이름" } }, undefined)).toBe("이름");
		expect(titleOf({ ...first, fields: { title: 42, name: "이름" } }, undefined)).toBe("이름");
		expect(titleOf({ ...first, fields: {} }, undefined)).toBe("");
		const custom = {
			locales: ["ko"],
			collections: {
				articles: {
					label: "기사",
					fields: {
						title: { type: "number" as const, label: "번호" },
						name: { type: "boolean" as const, label: "표시" },
						headline: { type: "text" as const, label: "머리기사" },
					},
				},
				metrics: {
					label: "지표",
					fields: { count: { type: "number" as const, label: "수" } },
				},
			},
		};
		expect(
			titleOf({ ...first, collection: "articles", fields: { title: 1, name: true, headline: "속보" } }, custom),
		).toBe("속보");
		expect(titleOf({ ...first, collection: "articles", fields: { headline: 99 } }, custom)).toBe("");
		expect(titleOf({ ...first, collection: "metrics", fields: { count: 7 } }, custom)).toBe("");
		expect(titleOf({ ...first, collection: "없는-컬렉션", fields: { title: "제목" } }, custom)).toBe("");
	});

	it("어느 언어든 발행됨이나 바뀜이면 발행본이 있다고 본다", () => {
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "published" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "changed", en: "draft" } })).toBe(true);
		expect(entryHasPublished({ ...first, locales: { ko: "draft", en: "draft" } })).toBe(false);
	});

	it("컬렉션의 제목 필드 키를 title → name → 첫 최상위 text 필드 순으로 고르고 비-text 필드는 건너뛴다", () => {
		expect(titleFieldKey(fixtures, "posts")).toBe("title");
		expect(titleFieldKey(fixtures, "tags")).toBe("name");
		expect(titleFieldKey(fixtures, "없는-컬렉션")).toBe("title");
		const text = { type: "text" as const, label: "글" };
		const num = { type: "number" as const, label: "수" };
		const schema = {
			locales: ["ko"],
			collections: {
				both: { label: "둘 다", fields: { name: text, title: text } },
				nonTextTitle: { label: "숫자 title", fields: { title: num, headline: text, name: text } },
				firstText: { label: "첫 text", fields: { title: num, name: num, headline: text, summary: text } },
				noText: { label: "text 없음", fields: { count: num } },
			},
		};
		expect(titleFieldKey({ schema }, "both")).toBe("title");
		expect(titleFieldKey({ schema }, "nonTextTitle")).toBe("name");
		expect(titleFieldKey({ schema }, "firstText")).toBe("headline");
		expect(titleFieldKey({ schema }, "noText")).toBe("title");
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
