import { describe, expect, it } from "vitest";
import type { ColumnDef } from "./columns.ts";
import {
	buildListQuery,
	cycleSort,
	hasActiveFilters,
	type ListSearch,
	movePlace,
	pickListFilters,
	placeOf,
} from "./query.ts";

const search: ListSearch = {
	folder: "f-1",
	status: ["draft"],
	where: { tags: ["t-1"] },
	sort: "title",
	order: "asc",
	locale: "ko",
};

describe("pages/list 자리와 정렬 계산", () => {
	it("회귀: 바꾼 것만 바뀐 자리로 가고 나머지 조건은 남으며, 바뀐 것이 없으면 이동하지 않는다", () => {
		expect(movePlace(search, { locale: "en" })).toEqual({ ...search, locale: "en" });
		expect(movePlace({ ...search, q: "봄" }, { locale: "en" })).toEqual({ ...search, q: "봄", locale: "en" });
		expect(movePlace(search, { q: "봄" })).toEqual({ ...search, q: "봄" });
		expect(movePlace(search, { folder: "f-2" })).toEqual({ ...search, folder: "f-2" });
		expect(movePlace(search, { status: ["draft"], where: { tags: ["t-1"] } })).toBeNull();
		expect(movePlace(search, { folder: "f-1", sort: { key: "title", order: "asc" } })).toBeNull();
	});

	it("비운 조건과 기본 정렬(만든 때 내림차순)은 주소에 적지 않는다", () => {
		const cleared = movePlace(search, { folder: null, q: null, status: [], where: { tags: [] }, sort: null });
		expect(Object.keys(cleared ?? {})).toEqual(["locale"]);
		const oldest = movePlace({}, { sort: { key: "created_at", order: "asc" } });
		expect(oldest).toEqual({ sort: "created_at", order: "asc" });
		expect(movePlace({}, { sort: { key: "title", order: "desc" } })).toEqual({ sort: "title", order: "desc" });
		expect(movePlace({}, { sort: { key: "created_at", order: "desc" } })).toBeNull();
	});

	it("주소에 정렬의 한쪽만 있으면 만든 때는 내림차순, 다른 열은 오름차순으로 채운다", () => {
		const sorts = [{}, { sort: "title" }, { order: "asc" }, { sort: "created_at" }] as const;
		expect(sorts.map((each) => placeOf(each).sort)).toEqual([
			null,
			{ key: "title", order: "asc" },
			{ key: "created_at", order: "asc" },
			null,
		]);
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
	const columns = [
		column("title", { sortable: true, filterable: false }),
		column("status", { kind: "status" }),
		column("tags", { many: true }),
		column("pinned", { fieldType: "boolean" }),
	];
	const query = (fieldFilters: Record<string, readonly string[]>) =>
		buildListQuery({
			collection: "posts",
			locale: "ko",
			isMultilingual: false,
			folderId: null,
			status: [],
			fieldFilters,
			columns,
			sort: "title",
			order: "asc",
		});

	it("예/아니요 칸은 참과 거짓 값으로 거르고, 고른 값이 없는 칸은 조건에서 뺀다", () => {
		expect(query({ pinned: ["true"], tags: [] }).where).toEqual({ pinned: { eq: true } });
		expect(query({ pinned: ["false"] }).where).toEqual({ pinned: { eq: false } });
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

	it("화면도 조회와 같은 규칙으로 걸러 낸 필터와 정렬을 쓰고, 상태 열의 이름으로 온 칸 필터는 버린다", () => {
		const untrusted = {
			status: ["old", "published", "draft"],
			fieldFilters: { status: ["draft"], tags: ["t-1"], old: ["x"] },
			sort: "title",
			order: "desc" as const,
		};
		expect(pickListFilters(untrusted, columns, false)).toEqual({
			status: ["draft", "published"],
			fieldFilters: { tags: ["t-1"] },
			sort: "title",
			order: "desc",
		});
		const multilingual = pickListFilters({ ...untrusted, status: ["untranslated"] }, columns, true);
		expect(multilingual.status).toEqual(["untranslated"]);
	});
});
