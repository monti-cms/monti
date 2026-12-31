import { describe, expect, it } from "vitest";
import {
	CODE_TEXT_EFFECTS,
	CORE_LINE_EFFECTS,
	codeBlockSettings,
	DEFAULT_CODE_LANGUAGES,
	DEFAULT_CODE_THEMES,
	knownLanguage,
} from "./index";

const ALL_TOOLS = { rules: true, fold: true, tooltip: true, textStyles: true, links: true };

describe("사이트의 코드 블록 설정", () => {
	it("BLK-CST-1 기본 설정은 26종 언어·듀얼 기본 테마·6종 줄 효과·5종 도구를 동결된 상수와 함께 제공한다", () => {
		const settings = codeBlockSettings();
		// BLK-CST-1.1
		expect([settings.languages.length, settings.languages]).toEqual([26, [...DEFAULT_CODE_LANGUAGES]]);
		// BLK-CST-1.1
		expect(settings.languages.filter((language) => !knownLanguage(language))).toEqual([]);
		// BLK-CST-1.1
		expect([settings.themes, settings.tools]).toEqual([{ light: "github-light", dark: "github-dark" }, ALL_TOOLS]);
		// BLK-CST-1.1
		expect(settings.lineEffects).toEqual([
			{ name: "highlight", label: "강조", offered: true },
			{ name: "focus", label: "초점", offered: true },
			{ name: "plus", label: "추가", offered: true },
			{ name: "minus", label: "삭제", offered: true },
			{ name: "warning", label: "경고", offered: true },
			{ name: "error", label: "오류", offered: true },
		]);
		const constants = [DEFAULT_CODE_LANGUAGES, DEFAULT_CODE_THEMES, CORE_LINE_EFFECTS, CODE_TEXT_EFFECTS];
		// BLK-CST-1.2
		expect([...constants, ...CORE_LINE_EFFECTS].filter((each) => !Object.isFrozen(each))).toEqual([]);
	});

	it("BLK-CST-2 사이트 설정으로 언어·테마·도구 토글·제외 효과·커스텀 줄 효과를 덮어쓰고 합칠 수 있다", () => {
		const themes = { light: "vitesse-light", dark: "vitesse-dark" };
		const settings = codeBlockSettings({
			themes,
			languages: ["ts", "py", "ts"],
			tools: { rules: false },
			omitLineEffects: ["warning"],
			lineEffects: [
				{ name: "note", label: "메모" },
				{ name: "highlight", label: "눈에 띄게" },
			],
		});
		// BLK-CST-2.1
		expect([settings.languages, settings.themes]).toEqual([["ts", "py"], themes]);
		// BLK-CST-2.2
		expect(settings.tools).toEqual({ ...ALL_TOOLS, rules: false });
		// BLK-CST-2.2
		expect(
			(["fold", "tooltip", "textStyles", "links"] as const).map(
				(name) => codeBlockSettings({ tools: { [name]: false } }).tools,
			),
		).toEqual(["fold", "tooltip", "textStyles", "links"].map((name) => ({ ...ALL_TOOLS, [name]: false })));
		// BLK-CST-2.3
		expect(settings.lineEffects.map(({ name, label, offered }) => [name, label, offered])).toEqual([
			["highlight", "눈에 띄게", true],
			["focus", "초점", true],
			["plus", "추가", true],
			["minus", "삭제", true],
			["warning", "경고", false],
			["error", "오류", true],
			["note", "메모", true],
		]);
	});

	it("BLK-CST-3 규칙에 맞지 않는 효과 이름과 예약 이름(`collapse`, `anchor`)은 거절한다", () => {
		// BLK-CST-3.1
		for (const name of ["BadName", "collapse", "anchor"])
			expect(() => codeBlockSettings({ lineEffects: [{ name, label: "효과" }] })).toThrow(`"${name}"`);
	});
});
