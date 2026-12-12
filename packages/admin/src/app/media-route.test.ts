import { describe, expect, it } from "vitest";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { filterMedia } from "./media-route.tsx";

const { media, folders } = fixturesOf("default");
const covers = folders.find((folder) => folder.name === "표지")?.id ?? "";

describe("미디어 거르기", () => {
	it("폴더 안의 파일만, all이면 모든 파일을 남긴다", () => {
		expect(filterMedia(media, "all", "")).toHaveLength(media.length);
		expect(filterMedia(media, covers, "").map((file) => file.filename)).toEqual([
			"cover-spring.jpg",
			"cover-summer.jpg",
			"cover-autumn.png",
			"cover-winter.webp",
		]);
	});

	it("찾는 말은 파일 이름에서 대소문자 없이 찾고, 폴더와 함께 건다", () => {
		expect(filterMedia(media, "all", " COVER-S ").map((file) => file.filename)).toEqual([
			"cover-spring.jpg",
			"cover-summer.jpg",
		]);
		expect(filterMedia(media, covers, "guide")).toEqual([]);
	});
});
