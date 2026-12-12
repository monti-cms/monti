import { describe, expect, it } from "vitest";
import { cssName, flatten, renderBase, toCssValue, toLiteral } from "./tokens.ts";

describe("tokens", () => {
	const base = flatten({ $description: "x", a: { b: "1px", c: "{a.b}" } });

	it("원본을 점 경로로 펴고 설명($) 키는 건너뛴다", () => {
		expect([...base.keys()]).toEqual(["a.b", "a.c"]);
	});

	it("변수 이름은 --monti- 와 경로다", () => {
		expect(cssName("palette.light.ink")).toBe("--monti-palette-light-ink");
	});

	it("참조는 CSS에서는 var()로, 값에서는 실제 값으로 풀린다", () => {
		expect(toCssValue("0 0 0 {a.b}", base, "t")).toBe("0 0 0 var(--monti-a-b)");
		expect(toLiteral("{a.c}", base, "t")).toBe("1px");
	});

	it("없는 참조는 어디서 났는지 알리며 던진다", () => {
		expect(() => toCssValue("{a.z}", base, "light.ink")).toThrow("light.ink");
	});

	it("기본 블록은 명시도 0인 :where(:root)다", () => {
		expect(renderBase(base)).toContain(":where(:root) {");
	});
});
