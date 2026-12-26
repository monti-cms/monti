import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { type BatchesNow, folderPlace, type ListingState, listingView, moreFailure, nextOffset } from "./listing.ts";

const folder = (id: string): Folder => ({
	id,
	scope: "media",
	name: id,
	parent_id: null,
	created_at: new Date(0).toISOString(),
});

describe("folderPlace", () => {
	it("회귀: 폴더가 없으면 최상위, 목록에 있으면 있음, 없으면 없음이다", () => {
		expect(folderPlace(null, undefined, false)).toBe("root");
		expect(folderPlace("a", [folder("b"), folder("a")], false)).toBe("present");
		expect(folderPlace("b", [folder("a")], false)).toBe("missing");
	});

	it("회귀: 폴더 목록을 아직 모르거나 다시 읽는 중이면 없다고 판단하지 않는다", () => {
		expect(folderPlace("b", undefined, false)).toBe("unknown");
		expect(folderPlace("b", [folder("a")], true)).toBe("unknown");
	});

	it("회귀: 캐시에 있는 폴더는 다시 읽는 중에도 있음이다", () => {
		expect(folderPlace("a", [folder("a")], true)).toBe("present");
	});
});

const base: ListingState = {
	loading: false,
	failed: false,
	correcting: false,
	transitioning: false,
	filtering: false,
	inFolder: false,
	itemCount: 0,
	total: 0,
	childFolderCount: 0,
};

describe("listingView", () => {
	it("회귀: 오류가 불러오는 중보다 앞서고, 바로잡는 중에는 불러오는 중이다", () => {
		expect(listingView({ ...base, loading: true, failed: true })).toBe("error");
		expect(listingView({ ...base, loading: true })).toBe("loading");
		expect(listingView({ ...base, correcting: true, itemCount: 3 })).toBe("loading");
	});

	it("회귀: 거르는 중에 항목이 없으면 결과 없음이다", () => {
		expect(listingView({ ...base, filtering: true })).toBe("noMatch");
		expect(listingView({ ...base, filtering: true, itemCount: 1 })).toBe("items");
	});

	it("회귀: 항목도 하위 폴더도 없으면 최상위는 첫 빈 화면, 하위 폴더는 빈 폴더다", () => {
		expect(listingView(base)).toBe("empty");
		expect(listingView({ ...base, inFolder: true })).toBe("emptyFolder");
		expect(listingView({ ...base, childFolderCount: 1 })).toBe("items");
		expect(listingView({ ...base, total: 2 })).toBe("items");
		expect(listingView({ ...base, transitioning: true })).toBe("items");
	});
});

describe("nextOffset", () => {
	const batch = (count: number, total: number) => ({ items: Array.from({ length: count }, () => ({})), total });

	it("남은 항목이 있으면 지금까지 읽은 수에서 이어 읽고, 다 읽었으면 멈춘다", () => {
		expect(nextOffset([batch(50, 65)])).toBe(50);
		expect(nextOffset([batch(50, 65), batch(15, 65)])).toBeUndefined();
		expect(nextOffset([batch(0, 0)])).toBeUndefined();
	});

	it("빈 묶음이 오면 전체 수가 더 크더라도 더 읽지 않는다", () => {
		expect(nextOffset([batch(50, 65), batch(0, 65)])).toBeUndefined();
	});
});

describe("moreFailure", () => {
	const error = new Error("다음 묶음 실패");
	const failedNow: BatchesNow = { scope: "글", pages: 1, hasMore: true, error, nextFailed: true };
	const held = { scope: "글", pages: 1, error };
	const quiet: BatchesNow = { ...failedNow, error: null, nextFailed: false };

	it("회귀: 다음 묶음의 실패는 앞 묶음을 다시 읽는 동안에도, 다시 읽기에 성공한 뒤에도 남는다", () => {
		expect(moreFailure(null, failedNow)).toEqual(held);
		expect(moreFailure(held, { ...quiet, error })).toBe(held);
		expect(moreFailure(held, quiet)).toBe(held);
	});

	it("회귀: 다음 묶음이 왔거나, 더 없거나, 다른 목록으로 바뀌었거나, 목록 자체를 다시 못 읽었으면 풀린다", () => {
		const cleared: Partial<BatchesNow>[] = [
			{ pages: 2 },
			{ hasMore: false },
			{ scope: "다른 목록" },
			{ pages: undefined },
			{ error: new Error("다시 읽기 실패") },
		];
		expect(cleared.map((change) => moreFailure(held, { ...quiet, ...change }))).toEqual(cleared.map(() => null));
		expect(moreFailure(null, { ...failedNow, pages: undefined })).toBeNull();
		expect(moreFailure(null, quiet)).toBeNull();
	});
});
