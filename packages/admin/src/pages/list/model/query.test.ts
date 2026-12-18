import { describe, expect, it } from "vitest";
import type { ColumnDef } from "./columns.ts";
import { buildListQuery, cycleSort, hasActiveFilters, type ListPlace, movePlace } from "./query.ts";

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

describe("목록 거르기", () => {
	const column = (key: string, change: Partial<ColumnDef>): ColumnDef => ({
		key,
		label: key,
		kind: "field",
		sortable: false,
		filterable: true,
		defaultVisible: true,
		...change,
	});
	const query = (fieldFilters: Record<string, readonly string[]>) =>
		buildListQuery({
			collection: "posts",
			locale: "ko",
			isMultilingual: false,
			folderId: null,
			status: [],
			fieldFilters,
			columns: [column("tags", { many: true }), column("pinned", { fieldType: "boolean" })],
			sort: "title",
			order: "asc",
			page: 1,
			pageSize: 25,
		});

	it("예/아니요 칸은 참과 거짓 값으로 거르고, 고른 값이 없는 칸은 조건에서 뺀다", () => {
		expect(query({ pinned: ["true"], tags: [] }).where).toEqual({ pinned: { eq: true } });
		expect(query({ pinned: ["false"] }).where).toEqual({ pinned: { eq: false } });
		expect(query({ old: ["x"] }).where).toEqual({ old: { eq: "x" } });
	});

	it("거르는 것이 없으면 검색어와 조건을 입력에 적지 않는다", () => {
		const input = query({ tags: [] });
		expect(["where" in input, "search" in input]).toEqual([false, false]);
	});

	it("검색어 · 상태 · 칸 필터 가운데 하나라도 있으면 거르는 중이고, 공백 검색어와 빈 필터는 아니다", () => {
		const none = { search: "  ", status: [], fieldFilters: { tags: [] } };
		expect([
			hasActiveFilters(none),
			hasActiveFilters({ ...none, fieldFilters: {} }),
			hasActiveFilters({ ...none, search: "봄" }),
			hasActiveFilters({ ...none, status: ["draft"] }),
			hasActiveFilters({ ...none, fieldFilters: { tags: [], series: ["s-1"] } }),
		]).toEqual([false, false, true, true, true]);
	});

	it("자리의 일부만 같으면 다른 자리로 간다", () => {
		const first = { ...place, page: 1 };
		const moves = [{ folder: "f-2" }, { q: "봄" }, { locale: "en" }, { folder: "f-2", page: 5 }];
		expect(moves.map((patch) => movePlace(first, patch))).toEqual([
			{ ...first, folder: "f-2" },
			{ ...first, q: "봄" },
			{ ...first, locale: "en" },
			{ ...first, folder: "f-2" },
		]);
	});
});
