import { describe, expect, it } from "vitest";
import { block, text } from "../__test__/docs";
import {
	CodeBlockAttrsShape,
	type CodeRule,
	codeProblems,
	type LineEffect,
	moveLineEffects,
	moveLineRules,
} from "./index";

const FIVE = "a\nb\nc\nd\ne";
const THREE = "a\nb\nc";
const codeBlock = (code: string, attrs?: Record<string, unknown>, ...marks: { type: string }[]) =>
	block("codeBlock", attrs, { content: [text(code, ...marks)] });
const lines = (name: string, start: number, end: number, attrs?: LineEffect["attrs"]): LineEffect => ({
	name,
	start,
	end,
	...(attrs ? { attrs } : {}),
});
const fold = (start: number, end: number) => lines("collapse", start, end);
const rule = (over: Partial<Record<keyof CodeRule, unknown>> = {}) => ({
	scope: "document",
	name: "bold",
	pattern: "a",
	flags: "g",
	...over,
});
const lineRule = (line: number): CodeRule => ({ scope: "line", line, name: "bold", pattern: "x", flags: "" });
const DOCUMENT_RULE: CodeRule = { scope: "document", name: "italic", pattern: "x", flags: "" };

/** 문제를 알리는 문장이 저마다 무엇을 가리키는지. */
const saysProblem = (value: string | null, named: string) => value?.includes(named) === true && /[가-힣]/.test(value);

describe("코드 블록 검증", () => {
	it("BLK-CVL-1 유효한 줄 효과·정상 중첩 접기·커스텀 줄 효과·글자 마크·규칙을 가진 코드 블록은 문제가 없다", () => {
		const attrs = {
			lines: [
				lines("highlight", 0, 1),
				lines("note", 1, 2),
				lines("focus", 2, 5),
				fold(0, 5),
				fold(1, 3),
				lines("collapse", 3, 5, { open: true }),
				lines("anchor", 0, 1, { id: "c1" }),
				lines("anchor", 0, 1, { id: "c2" }),
			],
			rules: [
				rule(),
				rule({ name: "codeTip", attrs: { text: "설명" } }),
				rule({ name: "codeFold", attrs: { open: true } }),
				rule({ scope: "line", line: 0 }),
				rule({ scope: "line", line: 4 }),
			],
		};
		const content = [
			text("a\nb", { type: "bold" }),
			text("\nc", { type: "codeTip" }),
			text("\nd", { type: "codeFold" }),
			{ type: "hardBreak" as const },
			text("e"),
		];
		// BLK-CVL-1.1
		expect(codeProblems(block("codeBlock", attrs, { content }))).toBeNull();
		// BLK-CVL-1.1
		expect([codeProblems(codeBlock(FIVE)), codeProblems(block("codeBlock"))]).toEqual([null, null]);
		const whole = { language: "ts", title: "a.ts", lineNumbers: true, meta: "wrap", ...attrs };
		// BLK-CVL-1.1
		expect([CodeBlockAttrsShape.parse(whole), CodeBlockAttrsShape.safeParse({ lineNumbers: false }).success]).toEqual([
			whole,
			false,
		]);
	});

	it("BLK-CVL-3 줄 범위를 벗어나거나 정수가 아닌 줄 효과와 잘못된 효과 이름은 문제로 보고한다", () => {
		const wrong: [LineEffect, named: string][] = [
			[lines("focus", -1, 1), "1번"],
			[lines("focus", 1.5, 2), "1번"],
			[lines("focus", 1, 1), "focus"],
			[lines("focus", 2, 1), "focus"],
			[lines("focus", 0, 4), "focus"],
			[lines("Bad", 0, 1), "1번"],
			[lines("a.b", 0, 1), "1번"],
			[lines("-a", 0, 1), "1번"],
		];
		// BLK-CVL-3.1
		for (const [effect, named] of wrong)
			expect(saysProblem(codeProblems(codeBlock(THREE, { lines: [effect] })), named)).toBe(true);
		const broken = { lines: [lines("plus", 0, 1), { name: "plus" }] };
		// BLK-CVL-3.1
		expect(saysProblem(codeProblems(codeBlock(THREE, broken)), "2번")).toBe(true);
		// BLK-CVL-3.1
		expect(
			[{ lines: "글" }, { lines: null }, { rules: {} }].map((attrs) => codeProblems(codeBlock(THREE, attrs))),
		).toEqual([expect.stringContaining("목록"), null, expect.stringContaining("목록")]);
	});

	it("BLK-CVL-4 서로 교차하거나 같은 줄에서 시작하는 접기는 문제로 보고한다", () => {
		// BLK-CVL-4.1
		for (const [a, b] of [
			[fold(0, 3), fold(2, 5)],
			[fold(2, 5), fold(0, 3)],
			[fold(0, 2), fold(0, 4)],
		])
			expect(saysProblem(codeProblems(codeBlock(FIVE, { lines: [a, b] })), `${b.start}–${b.end}`)).toBe(true);
	});

	it("BLK-CVL-5 이름이 비었거나 중복된 앵커와 허용되지 않은 코드 안 마크는 문제로 보고한다", () => {
		const anchor = (id?: string) => lines("anchor", 0, 1, id === undefined ? undefined : { id });
		const wrong: [ReturnType<typeof codeBlock>, named: string][] = [
			[codeBlock(THREE, { lines: [anchor("")] }), "이름"],
			[codeBlock(THREE, { lines: [anchor("  ")] }), "이름"],
			[codeBlock(THREE, { lines: [anchor()] }), "이름"],
			[codeBlock(THREE, { lines: [lines("anchor", 0, 1, { open: true })] }), "이름"],
			[codeBlock(THREE, { lines: [anchor("c1"), lines("anchor", 1, 2, { id: "c1" })] }), "c1"],
			[codeBlock(THREE, undefined, { type: "bold" }, { type: "link" }), "link"],
			[codeBlock(THREE, undefined, { type: "toString" }), "toString"],
		];
		// BLK-CVL-5.1
		for (const [each, named] of wrong) expect(saysProblem(codeProblems(each), named)).toBe(true);
	});

	it("BLK-CVL-6 형식이 잘못되었거나 코드 줄 밖을 가리키는 규칙은 문제로 보고한다", () => {
		const wrong: [ReturnType<typeof rule>, named: string][] = [
			[rule({ scope: "file" }), "1번"],
			[rule({ name: "link" }), "1번"],
			[rule({ attrs: { open: false } }), "1번"],
			[rule({ attrs: { text: 1 } }), "1번"],
			[rule({ attrs: { id: "c1" } }), "1번"],
			[rule({ pattern: "(" }), "/(/g"],
			[rule({ scope: "line", line: 3 }), "1번"],
			[rule({ scope: "line", line: -1 }), "1번"],
			[rule({ scope: "line" }), "1번"],
		];
		// BLK-CVL-6.1
		for (const [each, named] of wrong)
			expect(saysProblem(codeProblems(codeBlock(THREE, { rules: [each] })), named)).toBe(true);
		const second = [rule({ scope: "file" }), rule({ scope: "line", line: 3 })];
		// BLK-CVL-6.1
		for (const each of second)
			expect(saysProblem(codeProblems(codeBlock(THREE, { rules: [rule(), each] })), " 2번")).toBe(true);
	});
});

describe("편집을 따라가는 줄 효과", () => {
	const FOUR = "a\nb\nc\nd";

	it("BLK-CVL-2 코드 중간에 줄을 넣거나 지우면 줄 효과와 한 줄 규칙이 바뀐 위치로 따라간다", () => {
		const effects = [lines("plus", 0, 1), lines("anchor", 2, 3, { id: "c1" }), lines("focus", 0, 4)];
		const rules = [lineRule(2), DOCUMENT_RULE];
		const edits = (from: number, to: number, inserted: string) => [
			moveLineEffects(effects, FOUR, from, to, inserted).map(({ start, end }) => [start, end]),
			moveLineRules(rules, FOUR, from, to, inserted).map(({ line }) => line),
		];
		// BLK-CVL-2.1
		expect(edits(0, 0, "새 줄\n")).toEqual([
			[
				[1, 2],
				[3, 4],
				[1, 5],
			],
			[3, undefined],
		]);
		// BLK-CVL-2.1
		expect(moveLineEffects(effects, FOUR, 0, 0, "새 줄\n")[1]).toEqual(lines("anchor", 3, 4, { id: "c1" }));
		// BLK-CVL-2.1
		expect(moveLineRules(rules, FOUR, 0, 0, "새 줄\n")).toEqual([lineRule(3), DOCUMENT_RULE]);
		const unmoved: CodeRule[] = [
			{ ...DOCUMENT_RULE, line: 2 },
			{ scope: "line", name: "bold", pattern: "x", flags: "" },
		];
		// BLK-CVL-2.1
		expect(moveLineRules(unmoved, FOUR, 0, 0, "새 줄\n")).toEqual(unmoved);
		// BLK-CVL-2.2
		expect(edits(2, 4, "")).toEqual([
			[
				[0, 1],
				[1, 2],
				[0, 3],
			],
			[1, undefined],
		]);
		// BLK-CVL-2.2
		expect(edits(1, 3, "")).toEqual(edits(2, 4, ""));
		const moved: [from: number, to: number, inserted: string, number[][]][] = [
			// 첫 줄 안에서 글자만 고친다.
			[
				0,
				1,
				"글",
				[
					[0, 1],
					[2, 3],
					[0, 4],
				],
			],
			// 첫 줄 끝에서 줄을 바꾼다.
			[
				1,
				1,
				"\n새 줄",
				[
					[0, 1],
					[3, 4],
					[0, 5],
				],
			],
			// 둘째 줄부터 셋째 줄의 글까지 두 줄로 바꾼다.
			[
				2,
				5,
				"새\n줄",
				[
					[0, 1],
					[2, 3],
					[0, 4],
				],
			],
		];
		// BLK-CVL-2.1
		for (const [from, to, inserted, expected] of moved) expect(edits(from, to, inserted)[0]).toEqual(expected);
	});

	it("BLK-CVL-7 줄이 모두 지워진 효과·규칙과 줄 병합으로 겹치게 된 뒤쪽 접기는 자동으로 제거한다", () => {
		const effects = [lines("plus", 1, 2), fold(0, 2), fold(2, 5), lines("focus", 2, 3), fold(3, 5)];
		// 둘째 줄을 지우고 셋째 줄을 첫 줄에 붙인다.
		const merged = [FIVE, 1, 4, ""] as const;
		// BLK-CVL-7.1
		expect(moveLineEffects(effects, ...merged).map(({ name }) => name)).not.toContain("plus");
		// BLK-CVL-7.1
		expect(moveLineRules([lineRule(1), lineRule(2), DOCUMENT_RULE], ...merged)).toEqual([lineRule(0), DOCUMENT_RULE]);
		// BLK-CVL-7.2
		expect(moveLineEffects(effects, ...merged)).toEqual([fold(0, 1), lines("focus", 0, 1), fold(1, 3)]);
		// BLK-CVL-7.2
		expect(moveLineEffects([fold(0, 3), fold(2, 5)], FIVE, 2, 4, "")).toEqual([fold(0, 2)]);
		// BLK-CVL-7.1
		expect([
			moveLineEffects([lines("plus", 4, 5)], FIVE, 7, 9, ""),
			moveLineEffects([lines("plus", 1, 2)], FIVE, 1, 3, ""),
			moveLineEffects([lines("plus", 1, 2)], FIVE, 0, 4, ""),
		]).toEqual([[], [], []]);
		// BLK-CVL-7.1
		expect([
			moveLineEffects([lines("plus", 4, 5)], FIVE, 7, 9, "\n새"),
			moveLineEffects([lines("plus", 1, 2)], FIVE, 0, 3, ""),
			moveLineEffects([lines("plus", 4, 9)], FIVE, 0, 0, ""),
		]).toEqual([[lines("plus", 4, 5)], [lines("plus", 0, 1)], [lines("plus", 4, 5)]]);
	});
});
