import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { folderPlace, type ListingState, listingView } from "./listing.ts";

const folder = (id: string): Folder => ({ id, scope: "media", name: id, parent_id: null, created_at: new Date(0) });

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
