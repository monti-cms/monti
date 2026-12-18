import { describe, expect, it } from "vitest";
import { cycleSort, type ListPlace, movePlace } from "./query.ts";

const place: ListPlace = { folder: "f-1", q: null, page: 3, locale: "ko" };

describe("pages/list 자리와 정렬 계산", () => {
	it("회귀: 쪽만 바꾸면 그 쪽으로, 다른 것을 바꾸면 1쪽으로 가고, 바뀐 것이 없으면 이동하지 않는다", () => {
		expect(movePlace(place, { page: 4 })).toEqual({ ...place, page: 4 });
		expect(movePlace(place, { locale: "en" })).toEqual({ ...place, locale: "en", page: 1 });
		expect(movePlace(place, { q: "봄" })).toEqual({ ...place, q: "봄", page: 1 });
		expect(movePlace(place, { page: 3 })).toBeNull();
		expect(movePlace({ ...place, page: 1 }, { folder: "f-1" })).toBeNull();
	});

	it("회귀: 열 이름을 누르면 오름 → 내림 → 기본 정렬을 돌고, 만든 때는 오름과 내림만 오간다", () => {
		expect(cycleSort(null, "title")).toEqual({ key: "title", order: "asc" });
		expect(cycleSort({ key: "title", order: "asc" }, "title")).toEqual({ key: "title", order: "desc" });
		expect(cycleSort({ key: "title", order: "desc" }, "title")).toBeNull();
		expect(cycleSort({ key: "title", order: "desc" }, "date")).toEqual({ key: "date", order: "asc" });
		expect(cycleSort(null, "created_at")).toEqual({ key: "created_at", order: "asc" });
		expect(cycleSort({ key: "created_at", order: "asc" }, "created_at")).toBeNull();
	});
});
