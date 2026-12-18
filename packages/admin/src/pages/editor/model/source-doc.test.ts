import { describe, expect, it } from "vitest";
import type { Block } from "../../../data/types.ts";
import { comparableText, readableDoc } from "./source-doc.ts";
import { mediaIdsInValue } from "./source-value.ts";
import { diffWords } from "./text-diff.ts";

const ref = (id: string) => ({ type: "footnoteRef" as const, id });
const text = (value: string) => ({ type: "text" as const, text: value });
const sup = (value: string) => ({ ...text(value), marks: [{ type: "sup" }] });

describe("떼어 그리는 원문 블록", () => {
	it("각주 표시는 문서 차례의 번호로, 각주는 번호를 앞세운 문단으로 바꾼다", () => {
		const blocks: Block[] = [
			{ id: "q", type: "quote", children: [{ id: "p", type: "paragraph", content: [text("글"), ref("fn-b")] }] },
			{ id: "t", type: "table", attrs: { header: true, rows: [[[ref("fn-a")], "깨진 칸"], "깨진 줄"] } },
			{ id: "fn-a", type: "footnote", content: [text("가")] },
			{ id: "fn-b", type: "footnote", content: [text("나")] },
			{ id: "fn-c", type: "footnote" },
		];
		expect(readableDoc({ blocks }).blocks).toEqual([
			{ id: "q", type: "quote", children: [{ id: "p", type: "paragraph", content: [text("글"), sup("1")] }] },
			{ id: "t", type: "table", attrs: { header: true, rows: [[[sup("2")], "깨진 칸"], "깨진 줄"] } },
			{ id: "fn-a", type: "paragraph", content: [text("2. "), text("가")] },
			{ id: "fn-b", type: "paragraph", content: [text("1. "), text("나")] },
			{ id: "fn-c", type: "paragraph", content: [text("—. ")] },
		]);
	});

	it("사이트의 맞춤 블록은 종류 이름과 안의 글로 바꾼다", () => {
		const [callout] = readableDoc({ blocks: [{ id: "c", type: "callout", content: [text("알림")] }] }).blocks;
		expect(callout).toEqual({
			id: "c",
			type: "quote",
			children: [
				{ id: "c-type", type: "paragraph", content: [{ ...text("callout"), marks: [{ type: "code" }] }] },
				{ id: "c-text", type: "paragraph", content: [text("알림")] },
			],
		});
	});

	it("비교할 글은 줄바꿈과 표의 칸을 빈칸으로 잇는다", () => {
		const paragraph: Block = { id: "p", type: "paragraph", content: [text("앞"), { type: "hardBreak" }, text("뒤")] };
		const table: Block = { id: "t", type: "table", attrs: { rows: [[[text("가")], [text("나")]]] } };
		expect([comparableText(paragraph), comparableText(table), comparableText({ id: "d", type: "divider" })]).toEqual([
			"앞 뒤",
			"가 나",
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

	it("아주 긴 글은 낱말끼리 견주지 않고 통째로 바뀐 것으로 본다", () => {
		const long = (word: string) => Array.from({ length: 400 }, (_, index) => `${word}${index}`).join(" ");
		expect(diffWords(long("a"), long("b"))).toEqual([
			{ text: long("a"), change: "removed" },
			{ text: long("b"), change: "added" },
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
			mediaIdsInValue(conditional, { option: "gone" }),
			mediaIdsInValue(gallery, undefined),
			mediaIdsInValue({ type: "text" }, "m-1"),
		]).toEqual([["m-1"], ["m-2", "m-3"], [], [], []]);
	});
});
