import { describe, expect, it } from "vitest";
import { withOccurrenceKeys } from "./occurrence-keys.ts";
import { runPerEntry } from "./run-per-entry.ts";

describe("여러 글 한꺼번에 처리", () => {
	it("하나가 실패해도 멈추지 않고, 성공한 id와 첫 실패의 오류를 돌려준다", async () => {
		const calls: string[] = [];
		const result = await runPerEntry(["a", "b", "c", "d"], async (id) => {
			calls.push(id);
			if (id === "b" || id === "d") throw new Error(id);
		});
		expect(calls).toEqual(["a", "b", "c", "d"]);
		expect(result).toEqual({ ok: 2, fail: 2, succeeded: ["a", "c"], firstError: new Error("b") });
	});
});

describe("글 줄의 key", () => {
	it("같은 글이 되풀이되어도 key가 겹치지 않고 글의 차례는 그대로다", () => {
		const keyed = withOccurrenceKeys(["가", "나", "가", "가"]);
		expect(keyed.map(({ line }) => line)).toEqual(["가", "나", "가", "가"]);
		expect(new Set(keyed.map(({ key }) => key)).size).toBe(4);
	});
});
