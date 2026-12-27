import { describe, expect, it } from "vitest";
import { canonicalEqual } from "./canonical-equal.ts";

describe("키 순서와 무관한 비교", () => {
	it("회귀: 같은 글자를 NFC와 NFD로 적은 두 키는 순서만 바뀌면 같고 값이 서로 바뀌면 다르다", () => {
		const nfc = "\uAC00";
		const nfd = "\u1100\u1161";
		expect(canonicalEqual({ [nfc]: 1, [nfd]: 2 }, { [nfd]: 2, [nfc]: 1 })).toBe(true);
		expect(canonicalEqual({ [nfc]: 1, [nfd]: 2 }, { [nfc]: 2, [nfd]: 1 })).toBe(false);
	});
});
