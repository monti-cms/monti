import { describe, expect, it } from "vitest";
import type { Block } from "../../../data/types.ts";
import { blockPresentations, comparableText, groupRuns, readableDoc } from "./source-doc.ts";
import { mediaIdsInValue } from "./source-value.ts";
import { diffWords } from "./text-diff.ts";

const ref = (id: string) => ({ type: "footnoteRef" as const, id });
const text = (value: string) => ({ type: "text" as const, text: value });
const sup = (value: string) => ({ ...text(value), marks: [{ type: "sup" }] });

describe("떼어 그리는 원문 블록", () => {
	it("각주 표시는 문서 차례의 `[번호]` 위첨자로, 각주는 내용 문단으로 바꾼다", () => {
		const blocks: Block[] = [
			{ id: "q", type: "quote", children: [{ id: "p", type: "paragraph", content: [text("글"), ref("fn-b")] }] },
			{ id: "t", type: "table", attrs: { header: true, rows: [[[ref("fn-a")], "깨진 칸"], "깨진 줄"] } },
			{ id: "fn-a", type: "footnote", content: [text("가")] },
			{ id: "fn-b", type: "footnote", content: [text("나")] },
			{ id: "fn-c", type: "footnote" },
		];
		expect(readableDoc({ blocks }).blocks).toEqual([
			{ id: "q", type: "quote", children: [{ id: "p", type: "paragraph", content: [text("글"), sup("[1]")] }] },
			{ id: "t", type: "table", attrs: { header: true, rows: [[[sup("[2]")], "깨진 칸"], "깨진 줄"] } },
			{ id: "fn-a", type: "paragraph", content: [text("가")] },
			{ id: "fn-b", type: "paragraph", content: [text("나")] },
			{ id: "fn-c", type: "paragraph", content: [] },
		]);
		expect(Object.fromEntries(blockPresentations({ blocks }))).toMatchObject({
			p: { inQuote: true },
			"fn-a": { footnote: { number: 2, first: true } },
			"fn-b": { footnote: { number: 1, first: false } },
			"fn-c": { footnote: { number: undefined, first: false } },
		});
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

	it("글이 없는 맞춤 블록은 종류 이름만 남기고, 안의 블록은 그대로 품는다", () => {
		const inner: Block = { id: "i", type: "paragraph", content: [text("안")] };
		const named = (id: string, type: string): Block => ({
			id: `${id}-type`,
			type: "paragraph",
			content: [{ ...text(type), marks: [{ type: "code" }] }],
		});
		const blocks: Block[] = [
			{ id: "e", type: "embed" },
			{ id: "n", type: "callout", content: [], children: [inner] },
		];
		expect(readableDoc({ blocks }).blocks).toEqual([
			{ id: "e", type: "quote", children: [named("e", "embed")] },
			{ id: "n", type: "quote", children: [named("n", "callout"), inner] },
		]);
	});

	it("render가 그릴 수 있는 블록은 종류와 속성을 그대로 둔다", () => {
		const leaf = (type: string): Block => ({ id: type, type, attrs: { kept: type } });
		const holding = (type: string): Block => ({ ...leaf(type), children: [leaf("paragraph")] });
		const blocks = [
			...["paragraph", "heading", "codeBlock", "divider", "image", "file", "table"].map(leaf),
			...["bulletList", "orderedList", "checklist", "listItem", "quote"].map(holding),
		];
		expect(readableDoc({ blocks }).blocks).toEqual(blocks);
	});

	it("회귀: 없는 각주를 가리키는 표시는 번호를 쓰지 않고 빠진다", () => {
		const blocks: Block[] = [
			{ id: "p", type: "paragraph", content: [text("글"), ref("gone"), ref("fn")] },
			{ id: "fn", type: "footnote", content: [text("각주")] },
		];
		expect(readableDoc({ blocks }).blocks).toEqual([
			{ id: "p", type: "paragraph", content: [text("글"), sup("[1]")] },
			{ id: "fn", type: "paragraph", content: [text("각주")] },
		]);
	});

	it("회귀: 표의 칸 안에 `null`이 있거나 줄이 깨졌어도 나머지를 읽는다", () => {
		const table = (rows: unknown): Block => ({ id: "t", type: "table", attrs: { rows } });
		const broken = table([[[null, text("가"), null], null], null, [[text("나")]]]);
		const read = (block: Block) => [readableDoc({ blocks: [block] }).blocks[0], comparableText(block)];
		expect([broken, table("줄이 아님"), { id: "t", type: "table" }].map(read)).toEqual([
			[table([[[text("가")], null], null, [[text("나")]]]), "가  나"],
			[table("줄이 아님"), ""],
			[{ id: "t", type: "table" }, ""],
		]);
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

describe("떼어 낸 목록 항목의 표시", () => {
	const item = (id: string, attrs?: Block["attrs"], ...rest: Block[]): Block => ({
		id,
		type: "listItem",
		...(attrs ? { attrs } : {}),
		children: [{ id: `${id}-p`, type: "paragraph" }, ...rest],
	});
	const list = (type: string, children: Block[], attrs?: Block["attrs"]): Block => ({
		id: type,
		type,
		attrs,
		children,
	});
	const markersOf = (...blocks: Block[]) =>
		Object.fromEntries([...blockPresentations({ blocks })].filter(([, v]) => v.marker).map(([k, v]) => [k, v.marker]));

	it("점 · 번호 · 체크 표시를 항목의 첫 블록에만 붙인다", () => {
		const second: Block = { id: "b-more", type: "paragraph" };
		expect(
			markersOf(
				{ id: "p", type: "paragraph" },
				list("bulletList", [item("a"), item("b", undefined, second)]),
				list("orderedList", [item("c"), item("d")], { start: 3 }),
				list("checklist", [item("e", { checked: true }), item("f", { checked: "true" }), item("g")]),
			),
		).toEqual({
			"a-p": { kind: "bullet" },
			"b-p": { kind: "bullet" },
			"c-p": { kind: "ordered", text: "3." },
			"d-p": { kind: "ordered", text: "4." },
			"e-p": { kind: "check", checked: true },
			"f-p": { kind: "check", checked: false },
			"g-p": { kind: "check", checked: false },
		});
	});

	it("시작 번호가 쓸 수 없는 값이면 `1`부터 센다", () => {
		const firstOf = (start: unknown) => {
			const m = markersOf(list("orderedList", [item("a")], { start }))["a-p"];
			return m?.kind === "ordered" ? m.text : undefined;
		};
		expect([undefined, "3", 0, -2, 2.5, 1, 2].map(firstOf)).toEqual(["1.", "1.", "1.", "1.", "1.", "1.", "2."]);
	});

	it("인용 안의 목록과 목록 안의 목록도 저마다 표시를 갖고, 항목이 인용으로 시작하면 그 안의 첫 블록에 붙인다", () => {
		const quoted: Block = { id: "i", type: "listItem", children: [{ id: "q", type: "quote", children: [item("x")] }] };
		const nested = list("orderedList", [item("a", undefined, list("bulletList", [item("b")])), quoted]);
		expect(markersOf({ id: "outer", type: "quote", children: [nested] })).toEqual({
			"a-p": { kind: "ordered", text: "1." },
			"b-p": { kind: "bullet" },
			"x-p": { kind: "ordered", text: "2." },
		});
	});
});

describe("원문 칸의 블록 묶음", () => {
	it("같은 맨 바깥 목록 · 인용의 잇따른 블록만 한 묶음이 되고, 나란히 선 두 목록은 따로 묶인다", () => {
		const leaf = (id: string): Block => ({ id, type: "paragraph" });
		const listOf = (id: string, ...items: string[]): Block => ({
			id,
			type: "bulletList",
			children: items.map((item) => ({ id: `${item}-li`, type: "listItem", children: [leaf(item)] })),
		});
		const blocks: Block[] = [
			leaf("p"),
			listOf("l1", "a", "b"),
			listOf("l2", "c"),
			{ id: "q", type: "quote", children: [leaf("q1"), leaf("q2")] },
		];
		const runs = groupRuns(
			["p", "a", "b", "c", "q1", "q2"].map((id) => ({ id })),
			blockPresentations({ blocks }),
		);
		expect(runs.map((run) => [run.group?.kind, run.items.map((item) => item.id)])).toEqual([
			[undefined, ["p"]],
			["list", ["a", "b"]],
			["list", ["c"]],
			["quote", ["q1", "q2"]],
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
