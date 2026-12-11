import { describe, expect, it } from "vitest";
import { entrySearch, listSearch, mediaSearch, settingsTab } from "./search.ts";

describe("주소 검색 값", () => {
	it("목록: 맞는 값은 남기고 page는 수로 바꾼다", () => {
		expect(listSearch.parse({ status: "changed", locale: "en", folder: "root", q: "글", page: "3" })).toEqual({
			status: "changed",
			locale: "en",
			folder: "root",
			q: "글",
			page: 3,
		});
	});

	it("목록: 틀린 값은 버리고 나머지는 그대로 연다", () => {
		expect(listSearch.parse({ status: "gone", page: "0", q: "", locale: "ko" })).toEqual({ locale: "ko" });
		expect(listSearch.parse({ page: "2.5", q: "x".repeat(201) })).toEqual({});
	});

	it("목록: 정렬 · 찾을 곳 · 날짜 · 관계 거르기를 남기고 모르는 열은 버린다", () => {
		expect(
			listSearch.parse({ sort: "title", order: "asc", in: "slug", scope: "all", date: "7d", rel: { tags: "t1" } }),
		).toEqual({ sort: "title", order: "asc", in: "slug", scope: "all", date: "7d", rel: { tags: "t1" } });
		expect(listSearch.parse({ sort: "tags", order: "up", in: "fields", date: "1y", rel: "x" })).toEqual({});
	});

	it("글 · 미디어 · 설정 탭", () => {
		expect(entrySearch.parse({ locale: "ja", extra: 1 })).toEqual({ locale: "ja" });
		expect(mediaSearch.parse({ folder: "f", file: "" })).toEqual({ folder: "f" });
		expect([settingsTab("languages"), settingsTab("billing")]).toEqual(["languages", undefined]);
	});
});
