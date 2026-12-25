import { describe, expect, it } from "vitest";
import type { Collection } from "../../../data/types.ts";
import {
	type ColumnDef,
	columnAlign,
	defaultColumnSize,
	deriveColumns,
	EMPTY_COLUMN_PREFS,
	mergeColumnPrefs,
	moveColumn,
	toggleColumn,
} from "./columns.ts";

const LABELS = { status: "상태", title: "제목", slug: "주소", created: "생성일", updated: "수정일" };
const SCHEMA: Collection = {
	label: "글",
	fields: {
		title: { type: "text", label: "글 제목" },
		summary: { type: "text", label: "요약" },
		cover: { type: "media", label: "표지" },
		author: { type: "relation", to: "people", label: "글쓴이" },
		badges: { type: "select", options: ["새 글"], many: true, label: "배지" },
		pinned: { type: "boolean", label: "고정" },
		views: { type: "number" },
		day: { type: "date", label: "날짜" },
	} as Collection["fields"],
};
const all = () => deriveColumns(SCHEMA, LABELS);
const column = (key: string) => all().find((col) => col.key === key) as ColumnDef;

describe("목록 열 만들기", () => {
	it("칸마다 이름(없으면 칸의 key) · 종류 · 필터가 쓸 값을 담고, 요약과 그림은 숨긴 채 시작한다", () => {
		const kept = all().map(({ key, label, kind, fieldType, defaultVisible }) => [
			key,
			label,
			kind,
			fieldType,
			defaultVisible,
		]);
		expect(kept).toEqual([
			["title", "글 제목", "title", "text", true],
			["status", "상태", "status", undefined, true],
			["author", "글쓴이", "field", "relation", true],
			["badges", "배지", "field", "select", true],
			["pinned", "고정", "field", "boolean", true],
			["views", "views", "field", "number", true],
			["day", "날짜", "field", "date", true],
			["slug", "주소", "slug", undefined, false],
			["summary", "요약", "field", "text", false],
			["cover", "표지", "field", "media", false],
			["created_at", "생성일", "created", undefined, true],
			["updated_at", "수정일", "updated", undefined, false],
		]);
		expect(column("author")).toMatchObject({ to: "people", many: false });
		expect(column("badges")).toMatchObject({ options: ["새 글"], many: true });
		expect(
			all()
				.filter((col) => col.filterable)
				.map((col) => col.key),
		).toEqual(["status", "author", "badges", "pinned"]);
	});

	it("그림 · 관계 · 여러 개 고르는 칸과 상태로는 정렬할 수 없다", () => {
		const fixed = all().filter((col) => !col.sortable);
		expect(fixed.map((col) => col.key)).toEqual(["status", "author", "badges", "cover"]);
	});

	it("제목 칸이 없는 컬렉션은 고정 이름의 비정렬 제목 열을 쓰고, 비-text title·name을 건너뛰어 첫 text 필드를 제목 열로 고른다", () => {
		const [title, , slug] = deriveColumns({ label: "글", body: true, fields: {} }, LABELS);
		expect(title).toMatchObject({ key: "title", label: "제목", fieldType: "text", sortable: false, required: true });
		expect(slug).toMatchObject({ key: "slug", defaultVisible: false });
		const both = {
			name: { type: "text", label: "이름" },
			title: { type: "text", label: "글 제목" },
		} as Collection["fields"];
		expect(deriveColumns({ label: "글", fields: both }, LABELS)[0]).toMatchObject({ key: "title", sortable: true });
		const fallback = {
			title: { type: "number", label: "번호" },
			headline: { type: "text", label: "머리기사" },
		} as Collection["fields"];
		const fallbackCols = deriveColumns({ label: "기사", fields: fallback }, LABELS);
		expect(fallbackCols[0]).toMatchObject({ key: "headline", label: "머리기사", kind: "title", sortable: true });
		expect(fallbackCols.some((col) => col.key === "title" && col.fieldType === "number")).toBe(true);

		const numTitleOnly = deriveColumns(
			{ label: "번호", fields: { title: { type: "number", label: "번호" } } as Collection["fields"] },
			LABELS,
		);
		expect(numTitleOnly[0]).toMatchObject({ key: "__title__", kind: "title", sortable: false });
		expect(numTitleOnly.some((col) => col.key === "title" && col.fieldType === "number" && col.sortable)).toBe(true);

		const selectNameOnly = deriveColumns(
			{
				label: "분류",
				fields: { name: { type: "select", options: ["a"], label: "분류" } } as Collection["fields"],
			},
			LABELS,
		);
		expect(selectNameOnly[0]).toMatchObject({ key: "title", kind: "title", sortable: false });

		const countOnly = deriveColumns(
			{ label: "지표", fields: { count: { type: "number", label: "수" } } as Collection["fields"] },
			LABELS,
		);
		expect(countOnly[0]).toMatchObject({ key: "title", kind: "title", sortable: false });
	});

	it("수와 날짜만 오른쪽으로 맞추고, 제목은 넓게 상태와 날짜는 좁게 시작한다", () => {
		const right = all()
			.filter((col) => columnAlign(col) === "end")
			.map((col) => col.key);
		expect(right).toEqual(["views", "day", "created_at", "updated_at"]);
		expect(columnAlign(column("title"))).toBe("start");
		const sizes = ["title", "status", "created_at", "updated_at", "views"].map((key) =>
			defaultColumnSize(column(key), false),
		);
		expect(sizes).toEqual([540, 120, 120, 120, 200]);
		expect(defaultColumnSize(column("status"), true)).toBe(180);
	});
});

describe("목록 열 설정 바꾸기", () => {
	const widths = { title: 300 };

	it("저장한 설정이 없으면 기본으로 보이는 열만 보인다", () => {
		expect([...mergeColumnPrefs(all()).hidden]).toEqual(["slug", "summary", "cover", "updated_at"]);
	});

	it("열을 끄고 켜도 정한 차례와 너비, 다른 숨김은 그대로다", () => {
		const start = { order: ["status", "title"], hidden: ["slug"], widths };
		const off = toggleColumn(all(), start, "views");
		expect([off.order.slice(0, 2), off.hidden, off.widths]).toEqual([["status", "title"], ["slug", "views"], widths]);
		expect(toggleColumn(all(), off, "views").hidden).toEqual(["slug"]);
		expect(toggleColumn(all(), start, "없는 열")).toBe(start);
	});

	it("열을 옮겨도 숨김과 너비는 그대로이고, 없는 열은 옮기지 않는다", () => {
		const start = { order: [], hidden: ["slug"], widths };
		const moved = moveColumn(all(), start, "status", -1);
		expect([moved.order.slice(0, 2), moved.hidden, moved.widths]).toEqual([["status", "title"], ["slug"], widths]);
		expect(moveColumn(all(), start, "title", 1).order.slice(0, 2)).toEqual(["status", "title"]);
		expect(moveColumn(all(), start, "없는 열", 1)).toBe(start);
	});

	it("빈 설정은 모든 열을 보인다", () => {
		expect(EMPTY_COLUMN_PREFS).toEqual({ order: [], hidden: [], widths: {} });
	});
});
