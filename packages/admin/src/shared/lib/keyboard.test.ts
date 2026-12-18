import { describe, expect, it } from "vitest";
import { isComposingKey } from "./keyboard.ts";

describe("isComposingKey", () => {
	it("DOM 키 이벤트에서 조합 중이거나 keyCode 229인 키를 가린다", () => {
		expect(isComposingKey({ isComposing: true, keyCode: 13 })).toBe(true);
		expect(isComposingKey({ isComposing: false, keyCode: 229 })).toBe(true);
		expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false);
	});

	it("React 키 이벤트는 nativeEvent의 조합 여부와 자기 keyCode를 본다", () => {
		expect(isComposingKey({ nativeEvent: { isComposing: true, keyCode: 13 }, keyCode: 13 })).toBe(true);
		expect(isComposingKey({ nativeEvent: { isComposing: false, keyCode: 13 }, keyCode: 229 })).toBe(true);
		expect(isComposingKey({ nativeEvent: { isComposing: false, keyCode: 13 }, keyCode: 13 })).toBe(false);
	});
});
