import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { childFolders, collapseFolders } from "./shelf.ts";

const folder = (id: string, name: string, parent_id: string | null = null): Folder => ({
	id,
	scope: "posts",
	name,
	parent_id,
	created_at: new Date(0),
});

const many = (count: number) =>
	Array.from({ length: count }, (_, index) => folder(`f${index + 1}`, `폴더 ${index + 1}`));

describe("폴더 선반", () => {
	it("직속 하위 폴더만 이름순으로, 숫자는 크기대로 돌려준다", () => {
		const folders = [
			folder("b", "폴더 10"),
			folder("x", "안쪽", "b"),
			folder("a", "폴더 2"),
			folder("c", "가을"),
			folder("d", "폴더 1"),
		];
		expect(childFolders(folders, null).map((item) => item.name)).toEqual(["가을", "폴더 1", "폴더 2", "폴더 10"]);
		expect(childFolders(folders, "b").map((item) => item.id)).toEqual(["x"]);
	});

	it("한도보다 많으면 앞의 한도만큼 보이고 토글이 필요하다", () => {
		const result = collapseFolders(many(10), 5, false);
		expect(result.shown.map((item) => item.id)).toEqual(["f1", "f2", "f3", "f4", "f5"]);
		expect(result.toggle).toBe(true);
	});

	it("펼치면 모두 보이고 토글은 남는다", () => {
		const result = collapseFolders(many(10), 5, true);
		expect(result.shown).toHaveLength(10);
		expect(result.toggle).toBe(true);
	});

	it("하나만 숨게 되면 접지 않고 토글도 없다", () => {
		expect(collapseFolders(many(6), 5, false)).toEqual({ shown: many(6), toggle: false });
		expect(collapseFolders(many(5), 5, false)).toEqual({ shown: many(5), toggle: false });
	});

	it("방금 만들거나 이름을 바꾼 폴더는 접혀 있어도 제자리에 보인다", () => {
		const result = collapseFolders(many(10), 5, false, "f8");
		expect(result.shown.map((item) => item.id)).toEqual(["f1", "f2", "f3", "f4", "f5", "f8"]);
	});

	it("남겨 둔 폴더 때문에 하나만 숨게 되어도 접지 않는다", () => {
		expect(collapseFolders(many(7), 5, false, "f7")).toEqual({ shown: many(7), toggle: false });
	});
});
