import { afterEach, describe, expect, it } from "vitest";
import { readPref, withRecentModel, writePref } from "./prefs.ts";

afterEach(() => localStorage.clear());

describe("개인 설정", () => {
	it("저장한 것이 없으면 기본값이다", () => {
		expect(readPref("language")).toBe("ko");
		expect(readPref("listView")).toEqual({ pageSize: 50, mediaLayout: "grid" });
		expect(readPref("recentModels")).toEqual([]);
		expect(readPref("listColumns")).toEqual({});
	});

	it("목록의 열은 컬렉션마다 남고, 범위 밖 너비는 저장하지 않는다", () => {
		writePref("listColumns", { posts: { shown: ["status", "title"], widths: { status: 140 } } });
		expect(readPref("listColumns").posts).toEqual({ shown: ["status", "title"], widths: { status: 140 } });
		expect(() => writePref("listColumns", { posts: { shown: null, widths: { status: 20 } } })).toThrow();
	});

	it("monti.admin. 앞머리로 저장하고 다시 읽는다", () => {
		writePref("listView", { pageSize: 100, mediaLayout: "list" });
		expect(localStorage.getItem("monti.admin.listView")).toBe('{"pageSize":100,"mediaLayout":"list"}');
		expect(readPref("listView")).toEqual({ pageSize: 100, mediaLayout: "list" });
	});

	it("깨진 JSON이나 모양이 틀린 값은 기본값으로 읽는다", () => {
		localStorage.setItem("monti.admin.language", "{broken");
		localStorage.setItem("monti.admin.screenMode", JSON.stringify("blue"));
		localStorage.setItem("monti.admin.listView", JSON.stringify({ pageSize: 7, mediaLayout: "grid" }));
		expect([readPref("language"), readPref("screenMode"), readPref("listView").pageSize]).toEqual(["ko", "system", 50]);
	});

	it("틀린 값은 저장하지 않는다", () => {
		expect(() => writePref("language", "fr" as "ko")).toThrow();
		expect(localStorage.getItem("monti.admin.language")).toBeNull();
	});

	it("최근 모델은 최근 것이 앞이고 겹치지 않으며 5개까지다", () => {
		const models = ["a", "b", "c", "d", "e"];
		expect(withRecentModel(models, "c")).toEqual(["c", "a", "b", "d", "e"]);
		expect(withRecentModel(models, "f")).toEqual(["f", "a", "b", "c", "d"]);
	});
});
