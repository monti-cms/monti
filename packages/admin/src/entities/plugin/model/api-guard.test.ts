import { describe, expect, it } from "vitest";
import { invalidateKeyOf } from "./api-guard.ts";

describe("플러그인 API 경계 규칙", () => {
	it("빈 문자열·빈 배열·비문자열 첫 요소·세션 범위는 null로 무시하고 유효 범위는 새 배열로 복사한다", () => {
		expect(invalidateKeyOf("")).toBeNull();
		expect(invalidateKeyOf("session")).toBeNull();
		expect(invalidateKeyOf([] as never)).toBeNull();
		expect(invalidateKeyOf([""])).toBeNull();
		expect(invalidateKeyOf(["session", "current"])).toBeNull();
		expect(invalidateKeyOf([123 as never])).toBeNull();
		expect(invalidateKeyOf(null as never)).toBeNull();
		expect(invalidateKeyOf("entries")).toEqual(["entries"]);

		// 첫 요소가 접근 시마다 값을 바꾸는 getter여도 검사 시점 값으로 고정된 새 배열을 돌려준다.
		let reads = 0;
		const tricky = [] as unknown[];
		Object.defineProperty(tricky, 0, {
			enumerable: true,
			get: () => (reads++ === 0 ? "entries" : "session"),
		});
		tricky.length = 1;
		const normalized = invalidateKeyOf(tricky as never);
		expect(normalized).toEqual(["entries"]);
		expect(normalized).not.toBe(tricky);
	});
});
