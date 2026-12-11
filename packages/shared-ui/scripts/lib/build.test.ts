import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { color, fontScale, text, textVariant } from "../../src/index.ts";
import { buildOutputs } from "./build.ts";
import { typography } from "./test-tokens.ts";
import { parseTokens } from "./tokens.ts";

const root = join(import.meta.dirname, "../..");
const read = (file: string): string => readFileSync(join(root, file), "utf8");

const palette = (extra: Record<string, unknown> = {}) => ({
	"gray-1": { $value: { light: "#ffffff", dark: "#000000" } },
	"gray-2": { $value: { light: "#eeeeee", dark: "#111111" } },
	...extra,
});

/** 검증에 필요한 최소 토큰 파일. 색 팔레트와 의미 토큰만 바꿔 끼운다. */
function minimal(colorPalette: object, semantic: object = {}, role: Record<string, string> = {}): unknown {
	const group = (value: string) => ({ a: { $value: value } });
	return {
		color: { palette: colorPalette, semantic },
		space: group("2px"),
		radius: group("4px"),
		height: group("32px"),
		width: group("232px"),
		"icon-size": group("16px"),
		duration: group("100ms"),
		ease: group("ease"),
		shadow: group("none"),
		...typography(role),
	};
}

describe("토큰 빌드", () => {
	it("같은 입력으로 두 번 만들면 같은 산출물이 나온다", () => {
		const source = read("tokens/tokens.json");
		expect(buildOutputs(source).outputs).toEqual(buildOutputs(source).outputs);
	});

	it("커밋된 styles/tokens.css와 src/tokens.generated.ts는 새로 만든 것과 같다", () => {
		const { outputs } = buildOutputs(read("tokens/tokens.json"));
		expect(read("styles/tokens.css")).toBe(outputs["styles/tokens.css"]);
		expect(read("src/tokens.generated.ts")).toBe(outputs["src/tokens.generated.ts"]);
	});

	it("알 수 없는 별칭은 던진다", () => {
		const raw = minimal(palette(), { "bg-x": { $value: { light: "{nope}", dark: "{gray-1}" } } });
		expect(() => parseTokens(raw)).toThrow("알 수 없는 별칭: {nope}");
	});

	it("별칭 순환은 던진다", () => {
		const raw = minimal(palette(), {
			"bg-a": { $value: { light: "{bg-b}", dark: "{gray-1}" } },
			"bg-b": { $value: { light: "{bg-a}", dark: "{gray-1}" } },
		});
		expect(() => parseTokens(raw)).toThrow("별칭 순환");
	});

	it("dark 값이 없으면 던진다", () => {
		const raw = minimal(palette({ "gray-3": { $value: { light: "#cccccc" } } }));
		expect(() => parseTokens(raw)).toThrow("dark 값이 없습니다");
	});

	it("팔레트와 의미 토큰의 이름이 겹치면 던진다", () => {
		const raw = minimal(palette(), { "gray-1": { $value: { light: "{gray-2}", dark: "{gray-2}" } } });
		expect(() => parseTokens(raw)).toThrow("중복된");
	});

	it("역할이 없는 눈금 단계를 가리키면 빌드가 던진다", () => {
		const raw = minimal(palette(), {}, { size: "{size.99}" });
		expect(() => parseTokens(raw)).toThrow("text.body.$value.size: 없는 눈금 단계 {size.99}");
	});

	it("역할이 다른 종류의 눈금을 가리키면 던진다", () => {
		const raw = minimal(palette(), {}, { line: "{size.14}" });
		expect(() => parseTokens(raw)).toThrow("없는 눈금 단계 {size.14}");
	});

	it("AI 표시가 AI 색과 어긋나면 빌드가 던진다", () => {
		const raw = minimal(palette({ "ai-3": { $value: { light: "#e4eaf8", dark: "#252b3c" } } }));
		expect(() => buildOutputs(JSON.stringify(raw))).toThrow("ai-3");
	});
});

describe("tokens.css의 모양", () => {
	const css = read("styles/tokens.css");
	const [light = "", dark = ""] = css.split(":where(html:is(.dark");

	it("dark 블록에는 라이트와 다른 토큰만 있다", () => {
		expect(dark).toContain("--monti-bg-page: var(--monti-gray-2);");
		expect(dark).toContain("--monti-gray-1: #0e0d0b;");
		expect(dark).not.toContain("--monti-space-");
		expect(dark).not.toContain("--monti-bg-muted:");
		expect(dark).not.toContain("--monti-text-");
	});

	it("light 블록은 :where()로 감싸 색 구성표를 light로 둔다", () => {
		expect(light).toContain(":where(html:has(.monti-admin)) {\n\tcolor-scheme: light;");
		expect(dark).toContain("color-scheme: dark;");
	});

	it("bg-page는 라이트에서 gray-1(#faf9f5), 다크에서 gray-2(#1a1917)로 풀린다", () => {
		expect(color["bg-page"]).toMatchObject({ cssVar: "--monti-bg-page", light: "#faf9f5", dark: "#1a1917", ai: false });
	});

	it("fg-ai는 파랑 AI 색이다", () => {
		expect(color["fg-ai"]).toMatchObject({ light: "#2f56c8", dark: "#93adf5", ai: true });
	});

	it("code 색 값", () => {
		expect(color["code-violet"]).toMatchObject({ cssVar: "--monti-code-violet", light: "#6b3fa0", dark: "#c4a5ef" });
		expect(color["code-teal"]).toMatchObject({ cssVar: "--monti-code-teal", light: "#14625c", dark: "#7ad6cd" });
		expect(color["code-magenta"]).toMatchObject({ cssVar: "--monti-code-magenta", light: "#913f82", dark: "#cc8dbe" });
		expect(color["code-olive"]).toMatchObject({ cssVar: "--monti-code-olive", light: "#5c6413", dark: "#9eaa33" });
	});

	it("글자 역할은 자간 기본값 0em을 채운다", () => {
		expect(text.body.tracking).toBe("0em");
		expect(text.display.tracking).toBe("-0.02em");
	});
});

describe("글자 눈금과 역할", () => {
	const css = read("styles/tokens.css");
	const [light = ""] = css.split(":where(html:is(.dark");

	it("눈금 변수는 light 블록에 있다", () => {
		expect(light).toContain("--monti-font-size-14: 14px;");
		expect(light).toContain("--monti-font-line-20: 20px;");
		expect(light).toContain("--monti-font-weight-500: 500;");
		expect(light).toContain("--monti-font-tracking-tight: -0.015em;");
		expect(light).toContain("--monti-font-sans:");
	});

	it("역할 변수는 눈금 변수를 가리킨다", () => {
		expect(light).toContain("--monti-text-body-size: var(--monti-font-size-14);");
		expect(light).toContain("--monti-text-body-weight: var(--monti-font-weight-400);");
		expect(light).toContain("--monti-text-page-tracking: var(--monti-font-tracking-tight);");
	});

	it("변형 변수는 눈금 변수를 가리키고 역할 뒤에 온다", () => {
		expect(light).toContain("--monti-text-multiline-line: var(--monti-font-line-24);");
		expect(light).toContain("--monti-text-mono-family: var(--monti-font-mono);");
		expect(light.indexOf("--monti-text-mono-family")).toBeGreaterThan(light.indexOf("--monti-text-code-tracking"));
		expect(textVariant).toEqual({ multiline: { line: "24px" }, mono: { family: "mono" } });
	});

	it("남은 역할의 계산 값은 그대로다", () => {
		expect(text.body).toMatchObject({ size: "14px", line: "20px", weight: 400, tracking: "0em", family: "sans" });
		expect(text.micro).toMatchObject({ size: "11px", line: "14px", weight: 500 });
		expect(text.page).toMatchObject({ size: "22px", line: "28px", weight: 700, tracking: "-0.015em" });
		expect(text.code).toMatchObject({ size: "12px", line: "20px", family: "mono" });
		expect(Object.keys(text)).toHaveLength(12);
	});

	it("눈금 단계와 가족이 내보내진다", () => {
		expect(fontScale.size["14"]).toBe("14px");
		expect(fontScale.weight["500"]).toBe(500);
		expect(fontScale.tracking.tighter).toBe("-0.02em");
	});

	it("없앤 역할과 색 토큰은 어디에도 없다", () => {
		for (const gone of ["prose", "editor-code", "bg-block", "bg-danger-emphasis", "fg-disabled", "gray-4"]) {
			expect(css).not.toMatch(new RegExp(`--monti-(?:text-)?${gone}(?![\\w-])`));
		}
		expect(color).not.toHaveProperty("bg-block");
		expect(color).not.toHaveProperty("gray-4");
		expect(text).not.toHaveProperty("prose");
		expect(text).not.toHaveProperty("editor-code");
	});
});
