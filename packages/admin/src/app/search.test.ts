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

	it("글 · 미디어 · 설정 탭", () => {
		expect(entrySearch.parse({ locale: "ja", extra: 1 })).toEqual({ locale: "ja" });
		expect(mediaSearch.parse({ folder: "f", file: "" })).toEqual({ folder: "f" });
		expect([settingsTab("languages"), settingsTab("billing")]).toEqual(["languages", undefined]);
	});
});
