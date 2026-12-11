import { describe, expect, it } from "vitest";
import { en } from "./en.ts";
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
