import { describe, expect, it } from "vitest";
import type { TrashItem } from "../../../data/types.ts";
import { filterTrashItems, mayRestoreEntries, orderForRestore, sortTrashItems } from "./trash-model.ts";

function item(id: string, kind: TrashItem["kind"], name: string | null, iso: string, scope?: string): TrashItem {
	const trashed_at = new Date(iso);
	if (kind === "entry") return { id, kind, scope: scope ?? "posts", name, trashed_at };
	if (kind === "folder") return { id, kind, scope: scope ?? "posts", name: name ?? "", trashed_at };
	return {
		id,
		kind,
		scope: "media",
		name: name ?? "",
		mime_type: "image/png",
		url: "/fixture-media/picture-1.svg",
		trashed_at,
	};
}

describe("trash-model", () => {
	it("ADM-TRH-19 휴지통 목록에 종류 필터와 이름 검색을 적용한다", () => {
		const items = [
			item("e1", "entry", "old-notice", "2026-12-20T10:00:00Z"),
			item("e2", "entry", null, "2026-12-19T10:00:00Z"),
			item("f1", "folder", "임시 폴더", "2026-12-18T10:00:00Z"),
			item("m1", "media", "Banner-Wide.png", "2026-12-17T10:00:00Z"),
		];
		// ADM-TRH-19.1
		expect(filterTrashItems(items, { kind: "all", search: "   " })).toEqual(items);
		// ADM-TRH-19.2
		expect(filterTrashItems(items, { kind: "folder", search: "" })).toEqual([items[2]]);
		// ADM-TRH-19.3
		expect(filterTrashItems(items, { kind: "all", search: "  banner  " })).toEqual([items[3]]);
	});

	it("ADM-TRH-20 휴지통 목록을 지운 날 또는 이름 기준으로 정렬한다", () => {
		const older = item("e1", "entry", "post-10", "2026-12-10T10:00:00Z");
		const unnamed = item("e2", "entry", null, "2026-12-15T10:00:00Z");
		const blank = item("e3", "entry", "   ", "2026-12-12T10:00:00Z");
		const newer = item("m1", "media", "post-2", "2026-12-20T10:00:00Z");
		const input = [older, unnamed, blank, newer];
		const snapshot = [...input];

		// ADM-TRH-20.1
		expect([
			sortTrashItems(input, "trashed_at", "desc").map(({ id }) => id),
			sortTrashItems(input, "trashed_at", "asc").map(({ id }) => id),
		]).toEqual([
			["m1", "e2", "e3", "e1"],
			["e1", "e3", "e2", "m1"],
		]);
		// ADM-TRH-20.2
		expect([
			sortTrashItems(input, "name", "asc").map(({ id }) => id),
			sortTrashItems(input, "name", "desc").map(({ id }) => id),
		]).toEqual([
			["m1", "e1", "e2", "e3"],
			["e1", "m1", "e2", "e3"],
		]);
		// ADM-TRH-20.3
		expect(input).toEqual(snapshot);
	});

	it("ADM-TRH-21 일괄 복원 대상 항목을 지운 시각 최신순으로 정렬한다", () => {
		const earlierEntry = item("e1", "entry", "old-post", "2026-12-10T10:00:00Z");
		const sameTimeEntry = item("e2", "entry", "same-post", "2026-12-20T10:00:00Z");
		const laterFolder = item("f1", "folder", "안내", "2026-12-20T10:00:00Z");
		const input = [earlierEntry, sameTimeEntry, laterFolder];
		const snapshot = [...input];

		// ADM-TRH-21.1
		expect(orderForRestore(input).map(({ id }) => id)).toEqual(["f1", "e2", "e1"]);
		// ADM-TRH-21.2
		expect(input).toEqual(snapshot);
	});

	it("회귀: 이름 정렬에서 대소문자가 다른 이름과 빈 이름끼리의 순서를 안정적으로 유지한다", () => {
		const a = item("a", "media", "alpha.png", "2026-12-10T00:00:00Z");
		const b = item("b", "media", "Beta.png", "2026-12-11T00:00:00Z");
		const n1 = item("n1", "entry", null, "2026-12-12T00:00:00Z");
		const n2 = item("n2", "entry", "", "2026-12-13T00:00:00Z");
		const f1 = item("f1", "folder", "F1", "2026-12-10T00:00:00Z");
		const f2 = item("f2", "folder", "F2", "2026-12-10T00:00:00Z");
		const m1 = item("m1", "media", "M1", "2026-12-10T00:00:00Z");
		expect(sortTrashItems([n1, b, n2, a], "name", "asc").map(({ id }) => id)).toEqual(["a", "b", "n1", "n2"]);
		expect(sortTrashItems([a, n1, n2, b], "name", "desc").map(({ id }) => id)).toEqual(["b", "a", "n1", "n2"]);
		expect(sortTrashItems([n2, n1], "name", "asc").map(({ id }) => id)).toEqual(["n2", "n1"]);
		expect(orderForRestore([a, f1]).map(({ id }) => id)).toEqual(["f1", "a"]);
		expect(orderForRestore([f1, a]).map(({ id }) => id)).toEqual(["f1", "a"]);
		expect(orderForRestore([f1, f2]).map(({ id }) => id)).toEqual(["f1", "f2"]);
		expect(orderForRestore([a, m1]).map(({ id }) => id)).toEqual(["a", "m1"]);
		expect([
			mayRestoreEntries(item("e", "entry", "글", "2026-12-10T00:00:00Z", "posts")),
			mayRestoreEntries(item("fp", "folder", "글 폴더", "2026-12-10T00:00:00Z", "posts")),
			mayRestoreEntries(item("fm", "folder", "미디어 폴더", "2026-12-10T00:00:00Z", "media")),
			mayRestoreEntries(item("m", "media", "a.png", "2026-12-10T00:00:00Z")),
		]).toEqual([true, true, false, false]);
	});
});
