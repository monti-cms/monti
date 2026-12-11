import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type AiUsageConfig, checkTokenLayer, checkUsageLayer } from "./ai-check.ts";
import { isBlue } from "./color.ts";
import { typography } from "./test-tokens.ts";
import { parseTokens } from "./tokens.ts";

const root = join(import.meta.dirname, "../..");
const config = JSON.parse(readFileSync(join(root, "tokens/ai-usage.json"), "utf8")) as AiUsageConfig;
const real = parseTokens(JSON.parse(readFileSync(join(root, "tokens/tokens.json"), "utf8")));
const aiNames = real.color.filter((t) => t.ai).map((t) => t.name);

const dirs: string[] = [];
afterEach(() => {
	for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture(files: Record<string, string>): string {
	const dir = mkdtempSync(join(tmpdir(), "shared-ui-ai-"));
	dirs.push(dir);
	for (const [name, content] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, name)), { recursive: true });
		writeFileSync(join(dir, name), content);
	}
	return dir;
}

const usage = (files: Record<string, string>) => checkUsageLayer(fixture(files), config, aiNames);

function tokens(extra: Record<string, unknown>) {
	const group = (value: string) => ({ a: { $value: value } });
	return parseTokens({
		color: { palette: { "gray-1": { $value: { light: "#faf9f5", dark: "#0e0d0b" } } }, semantic: extra },
		space: group("2px"),
		radius: group("4px"),
		height: group("32px"),
		width: group("232px"),
		"icon-size": group("16px"),
		duration: group("100ms"),
		ease: group("ease"),
		shadow: group("none"),
		...typography(),
	});
}

describe("파랑 판정", () => {
	it("따뜻한 회색, 초록, 호박, code-teal은 파랑이 아니다", () => {
		for (const value of ["#faf9f5", "#1c1b18", "#336a4f", "#aa7406", "#14625c", "#7ad6cd", "rgba(28, 27, 24, 0.18)"]) {
			expect(isBlue(value), value).toBe(false);
		}
	});

	it("AI 파랑은 파랑이고, 투명하면 아니다", () => {
		expect(isBlue("#2f56c8")).toBe(true);
		expect(isBlue("hsl(220 60% 50%)")).toBe(true);
		expect(isBlue("rgba(47, 86, 200, 0)")).toBe(false);
	});
});

describe("토큰 층", () => {
	it("실제 tokens.json은 통과한다", () => {
		expect(checkTokenLayer(real, "tokens.json", () => 1)).toEqual([]);
	});

	it("AI 색을 가리키는데 표시가 없는 토큰은 실패한다", () => {
		const set = tokens({
			"fg-ai": { $value: { light: "{gray-1}", dark: "{gray-1}" }, $extensions: { monti: { ai: true } } },
			"fg-other": { $value: { light: "{fg-ai}", dark: "{fg-ai}" } },
		});
		const problems = checkTokenLayer(set, "tokens.json", () => 7);
		expect(problems.map((p) => p.message)).toEqual([expect.stringContaining("fg-other")]);
		expect(problems[0]?.line).toBe(7);
	});

	it("AI 색이 아닌 토큰의 파랑 값은 실패한다", () => {
		const set = tokens({ "fg-link": { $value: { light: "#2f56c8", dark: "#93adf5" } } });
		expect(checkTokenLayer(set, "tokens.json", () => 1).map((p) => p.message)).toEqual([
			expect.stringContaining("light 값 #2f56c8"),
			expect.stringContaining("dark 값 #93adf5"),
		]);
	});
});

describe("사용 층", () => {
	it("AI 전용이 아닌 파일의 AI 토큰 참조는 실패한다", () => {
		const problems = usage({
			"src/button.tsx": "const a = 1;\nconst c = 'var(--monti-fg-ai)';\n",
			"src/card.tsx": 'const n = "ai-3";\n',
			"src/tag.tsx": 'const n = "bg-monti-ai-muted";\n',
			"src/type.ts": 'import type { AiColorName } from "./tokens.generated.ts";\n',
		});
		expect(problems.map((p) => `${p.file}:${p.line}`)).toEqual([
			"src/button.tsx:2",
			"src/card.tsx:1",
			"src/tag.tsx:1",
			"src/type.ts:1",
		]);
	});

	it("AI 전용 파일(ai-chip.tsx)의 AI 토큰 참조는 통과한다", () => {
		expect(
			usage({
				"src/ai-chip.tsx": 'const c = "var(--monti-fg-ai)";\n',
				"src/ai/panel.css": "a { color: var(--monti-ai-11); }",
			}),
		).toEqual([]);
	});

	it("파랑 리터럴은 어디서든 실패한다", () => {
		const problems = usage({
			"src/plain.css": "a { color: #2f56c8; }\n",
			"src/ai-chip.tsx": 'const c = "rgb(47 86 200)";\n',
			"styles/page.css": "a { color: hsla(220, 60%, 50%, 1); }\n",
		});
		expect(problems.map((p) => p.file)).toEqual(["src/ai-chip.tsx", "src/plain.css", "styles/page.css"]);
	});

	it("파랑이 아닌 리터럴은 통과한다", () => {
		expect(usage({ "src/code.css": "a { color: #3a7a52; b: #b5442f; c: rgba(28, 27, 24, 0.18); }\n" })).toEqual([]);
	});

	it("생성 파일, 테스트, 스캔 밖의 파일은 보지 않는다", () => {
		expect(
			usage({
				"src/tokens.generated.ts": 'const a = "fg-ai"; const b = "#2f56c8";\n',
				"src/x.test.ts": 'const b = "#2f56c8";\n',
				"scripts/x.ts": 'const b = "#2f56c8";\n',
				"docs/x.css": "a { color: #2f56c8; }\n",
			}),
		).toEqual([]);
	});

	it("패키지의 실제 소스는 통과한다", () => {
		expect(checkUsageLayer(root, config, aiNames)).toEqual([]);
	});
});
