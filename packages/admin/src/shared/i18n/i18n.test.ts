import { describe, expect, it } from "vitest";
import { en } from "./en.ts";
import { localeName } from "./format.ts";
import { errorMessage } from "./i18n.tsx";
import { ko } from "./ko.ts";

describe("errorMessage", () => {
	it("core의 실패 코드를 그 언어의 말로, 코드가 없으면 unknown으로", () => {
		expect(errorMessage(ko, { code: "CONFLICT" })).toBe(ko.errors.CONFLICT);
		expect(errorMessage(en, { code: "UNAUTHORIZED" })).toBe(en.errors.UNAUTHORIZED);
		expect(errorMessage(ko, new TypeError("Failed to fetch"))).toBe(ko.errors.unknown);
		expect(errorMessage(ko, { code: "toString" })).toBe(ko.errors.unknown);
	});
});

describe("말 한 벌", () => {
	it("영어는 한국어와 같은 칸을 모두 채운다", () => {
		const keys = (value: object): string[] =>
			Object.entries(value).flatMap(([key, inner]) =>
				inner !== null && typeof inner === "object" && !Array.isArray(inner)
					? keys(inner).map((sub) => `${key}.${sub}`)
					: [key],
			);
		expect(keys(en)).toEqual(keys(ko));
		expect(en.ai.suggestions).toHaveLength(ko.ai.suggestions.length);
		expect(ko.list.range(1, 25, 26)).toBe("1–25 / 26편");
		expect(localeName("ko", "ko")).toBe("한국어");
	});
});
