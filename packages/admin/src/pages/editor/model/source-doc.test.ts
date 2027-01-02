import { describe, expect, it } from "vitest";
import type { Block } from "../../../data/types.ts";
import { diffWords } from "../../../shared/lib/text-diff.ts";
import { comparableText } from "./source-doc.ts";
import { mediaIdsInValue } from "./source-value.ts";

const text = (value: string) => ({ type: "text" as const, text: value });

describe("비교할 원문 글", () => {
	it("회귀: 표의 칸 안에 `null`이 있거나 줄이 깨졌어도 나머지를 읽는다", () => {
		const table = (rows: unknown): Block => ({ id: "t", type: "table", attrs: { rows } });
		const broken = table([[[null, text("가"), null], null], null, [[text("나")]]]);
		expect([broken, table("줄이 아님"), { id: "t", type: "table" }].map(comparableText)).toEqual(["가  나", "", ""]);
	});

	it("비교할 글은 줄바꿈과 표의 칸을 빈칸으로 잇는다", () => {
		const paragraph: Block = { id: "p", type: "paragraph", content: [text("앞"), { type: "hardBreak" }, text("뒤")] };
		const table: Block = { id: "t", type: "table", attrs: { rows: [[[text("가")], [text("나")]]] } };
		const image: Block = { id: "i", type: "image", attrs: { caption: "캡션" } };
		expect([paragraph, table, { id: "d", type: "divider" }, image].map(comparableText)).toEqual([
			"앞 뒤",
			"가 나",
			"",
			"",
		]);
	});
});

describe("낱말 비교", () => {
	it("같은 앞뒤는 두고 바뀐 낱말만 지움과 더함으로 나눈다", () => {
		expect(diffWords("그 키를 지우고 새로 만든다", "그 키를 바로 끄고 새로 만든다")).toEqual([
			{ text: "그 키를 " },
			{ text: "지우고", change: "removed" },
			{ text: "바로 끄고", change: "added" },
			{ text: " 새로 만든다" },
		]);
		expect(diffWords("a b c d", "x b c y")).toEqual([
			{ text: "a", change: "removed" },
			{ text: "x", change: "added" },
			{ text: " b c " },
			{ text: "d", change: "removed" },
			{ text: "y", change: "added" },
		]);
		expect([diffWords("", "새 글"), diffWords("같은 글", "같은 글"), diffWords("", "")]).toEqual([
			[{ text: "새 글", change: "added" }],
			[{ text: "같은 글" }],
			[],
		]);
	});

	it("먼저 만나는 같은 낱말이 아니라, 남는 글이 가장 긴 짝을 고른다", () => {
		expect(diffWords("가 나 다 라", "나 다 가 라")).toEqual([
			{ text: "가 ", change: "removed" },
			{ text: "나 다" },
			{ text: " 가", change: "added" },
			{ text: " 라" },
		]);
		expect(diffWords("나 다 가 라", "가 나 다 라")).toEqual([
			{ text: "가 ", change: "added" },
			{ text: "나 다" },
			{ text: " 가", change: "removed" },
			{ text: " 라" },
		]);
	});

	it("아주 긴 글은 낱말끼리 견주지 않고 통째로 바뀐 것으로 본다", () => {
		const long = (word: string) => Array.from({ length: 400 }, (_, index) => `${word}${index}`).join(" ");
		expect(diffWords(long("a"), long("b"))).toEqual([
			{ text: long("a"), change: "removed" },
			{ text: " " },
			{ text: long("b"), change: "added" },
		]);
	});

	it("공백만 겹치고 실제 글자가 대부분 바뀐 문장은 조각을 섞지 않고 통째로 비교한다", () => {
		expect(diffWords("예전 첫 문장 내용", "완전히 다른 새로운 글")).toEqual([
			{ text: "예전 첫 문장 내용", change: "removed" },
			{ text: " " },
			{ text: "완전히 다른 새로운 글", change: "added" },
		]);
	});
});

describe("필드 값이 가리키는 미디어", () => {
	it("단건 · 다건과 조건부 안쪽 칸의 id를 모은다", () => {
		const gallery = { type: "media", many: true } as const;
		const conditional = {
			type: "conditional",
			options: { photo: { fields: { gallery, memo: { type: "text" } } } },
		} as const;
		expect([
			mediaIdsInValue({ type: "media" }, "m-1"),
			mediaIdsInValue(conditional, { option: "photo", fields: { gallery: ["m-2", "m-3"], memo: "m" } }),
			mediaIdsInValue(conditional, { option: "photo" }),
			mediaIdsInValue(conditional, { option: "gone" }),
			mediaIdsInValue(gallery, undefined),
			mediaIdsInValue({ type: "text" }, "m-1"),
		]).toEqual([["m-1"], ["m-2", "m-3"], [], [], [], []]);
	});
});
