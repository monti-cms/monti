import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checks, type Resolved, ratio } from "./contrast.ts";

describe("contrast", () => {
	it("검정과 흰색은 21:1", () => {
		expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 5);
	});

	it("6자리 16진이 아니면 던진다", () => {
		expect(() => ratio("red", "#ffffff")).toThrow("16진");
	});

	it("만든 토큰이 모든 대비 조건을 지킨다(어두운 AI 글자는 단계마다 4.5:1)", () => {
		const tokens = JSON.parse(readFileSync(new URL("../../tokens/tokens.json", import.meta.url), "utf8")) as Resolved;
		const failing = checks(tokens).filter((c) => ratio(c.fg, c.bg) < c.min);
		expect(failing.map((c) => c.name)).toEqual([]);
	});
});
