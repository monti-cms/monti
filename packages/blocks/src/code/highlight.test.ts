import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { describe, expect, it, vi } from "vitest";
import {
	codeHighlighter,
	colorsOf,
	DEFAULT_CODE_THEMES,
	knownLanguage,
	languageName,
	loadLanguage,
	MAX_HIGHLIGHT_CHARS,
	MAX_HIGHLIGHT_LINE_CHARS,
} from "./index";

const CODE = "const a = 1;\n\nb;";
const PLAIN = [[{ text: "const a = 1;" }], [], [{ text: "b;" }]];

const openCore = () => createHighlighterCore({ engine: createJavaScriptRegexEngine(), themes: [], langs: [] });

describe("하이라이터", () => {
	it("BLK-CSH-3 등록된 언어의 표시 이름과 지원 여부를 조회할 수 있다", () => {
		// BLK-CSH-3.1
		expect(["ts", "typescript", "docker", "not-a-lang", "toString"].map(languageName)).toEqual([
			"TypeScript",
			"TypeScript",
			"Dockerfile",
			"not-a-lang",
			"toString",
		]);
		// BLK-CSH-3.2
		expect(["ts", "typescript", "not-a-lang", "toString"].map(knownLanguage)).toEqual([true, true, false, false]);
	});

	it("BLK-CSH-4 같은 언어를 동시에 여러 번 불러와도 문법 로드는 한 번만 실행되고 실패한 뒤에는 다시 시도할 수 있다", async () => {
		const highlighter = await openCore();
		const loading = vi.spyOn(highlighter, "loadLanguage");
		const colors = colorsOf(highlighter, DEFAULT_CODE_THEMES);
		const both = await Promise.all([colors.load("ts"), colors.load("ts")]);
		// BLK-CSH-4.1
		expect([both, loading.mock.calls.length, colors.has("ts")]).toEqual([[true, true], 1, true]);
		// BLK-CSH-4.1
		expect([await colors.load("ts"), await loadLanguage(highlighter, "ts"), loading.mock.calls.length]).toEqual([
			true,
			true,
			1,
		]);
		loading.mockRejectedValueOnce(new Error("불러오지 못함"));
		// BLK-CSH-4.2
		expect([await colors.load("py"), colors.has("py")]).toEqual([false, false]);
		// BLK-CSH-4.2
		expect([await colors.load("py"), colors.has("py"), loading.mock.calls.length]).toEqual([true, true, 3]);
	});

	it("BLK-CSH-5 알 수 없는 테마는 기본 테마로, 미로드·미지원 언어와 전체·한 줄 길이 상한을 넘긴 코드는 평문으로 폴백한다", async () => {
		const colors = await codeHighlighter(
			{ themes: { light: "no-such-theme", dark: "vitesse-dark" }, languages: ["ts"] },
			{ lazy: true },
		);
		// BLK-CSH-5.1
		expect([colors.themes, await colors.load("not-a-lang")]).toEqual([
			{ light: "github-light", dark: "vitesse-dark" },
			false,
		]);
		// BLK-CSH-5.1
		expect(
			(await codeHighlighter({ themes: { light: "vitesse-light", dark: "toString" }, languages: [] })).themes,
		).toEqual({ light: "vitesse-light", dark: "github-dark" });
		// BLK-CSH-5.2
		expect([colors.has("ts"), colors.has(undefined), colors.lines(CODE, "ts"), colors.lines(CODE, undefined)]).toEqual([
			false,
			false,
			PLAIN,
			PLAIN,
		]);
		await colors.load("ts");
		// 첫 줄은 실제 문법 토큰, 나머지는 짧은 주석으로 전체 길이 경계만 채운다.
		const padding = `//${"a".repeat(17)}\n`;
		const longest = `a();\n${padding.repeat(Math.ceil(MAX_HIGHLIGHT_CHARS / padding.length))}`.slice(
			0,
			MAX_HIGHLIGHT_CHARS,
		);
		// BLK-CSH-5.2
		expect([colors.lines(`${longest}a`, "ts")[0], colors.lines(longest, "ts")[0][0].light]).toEqual([
			[{ text: "a();" }],
			expect.stringMatching(/^#/),
		]);
		// BLK-CSH-5.2
		expect(colors.lines(CODE, "ts")[0][0]).toEqual({ text: "const", light: "#D73A49", dark: "#CB7676" });
		const long = "a".repeat(99_000);
		const [before, middle, , after] = colors.lines(`${CODE.split("\n")[0]}\n${long}\n\nconst b = 2;`, "ts");
		// BLK-CSH-5.2
		expect([before[0], middle, after[0]]).toEqual([
			{ text: "const", light: "#D73A49", dark: "#CB7676" },
			[{ text: long }],
			{ text: "const", light: "#D73A49", dark: "#CB7676" },
		]);
		const [fits, over] = [0, 1].map((extra) => "const a = 1;".padEnd(MAX_HIGHLIGHT_LINE_CHARS + extra, "a"));
		// BLK-CSH-5.2
		expect(colors.lines(`${fits}\n${over}`, "ts").map(([first]) => first)).toEqual([
			{ text: "const", light: "#D73A49", dark: "#CB7676" },
			{ text: over },
		]);
		const eager = await codeHighlighter({ languages: ["md", "not-a-lang", "toString"] });
		// BLK-CSH-5.2
		expect([eager.has("md"), eager.lines("**a** *b*\n~c~", "md").flat()]).toEqual([
			true,
			[
				{ text: "**a**", light: "#24292E", dark: "#E1E4E8", fontStyle: 2 },
				{ text: " ", light: "#24292E", dark: "#E1E4E8" },
				{ text: "*b*", light: "#24292E", dark: "#E1E4E8", fontStyle: 1 },
				{ text: "~c~", light: "#24292E", dark: "#E1E4E8" },
			],
		]);
	});
});
