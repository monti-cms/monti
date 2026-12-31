import type { Block } from "@monti-cms/core";
import { type BlockRenderProps, MontiDoc } from "@monti-cms/render";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { codeAs, effect, text } from "../__test__/docs";
import { type CodeColors, codeHighlighter } from "../code/index";
import { type CreateComponentsOptions, createComponents } from "./index";
import { type CodePart, codeViewOf } from "./model/code-view";

const code = await codeHighlighter({ languages: ["ts"] });
const htmlOf = (target: Block, options: CreateComponentsOptions = { code }) =>
	renderToStaticMarkup(createElement(MontiDoc, { doc: { blocks: [target] }, components: createComponents(options) }));
const PLAIN: CodeColors = { ...code, lines: (source) => source.split("\n").map((each) => [{ text: each }]) };

/** 그릴 모양을 짧게 적은 것. 줄은 `번호:조각`, 접기는 `[머리 …나머지]`다. */
const outline = (parts: readonly CodePart[]): string[] =>
	parts.map((part) =>
		"number" in part
			? `${part.number}:${JSON.stringify(part.pieces)}`
			: `${part.open ? "open" : "shut"}[${outline([part.head, ...part.rest]).join(" ")}]`,
	);
const viewOf = (over: Partial<Parameters<typeof codeViewOf>[0]>, painted?: Parameters<typeof codeViewOf>[1]) => {
	const source = over.code ?? "";
	return codeViewOf(
		{ code: source, lineNumbers: false, lines: [], rules: [], content: [text(source)], ...over },
		painted,
	);
};

/** 요소 나무에서 함수로 만든 컴포넌트에 넘긴 props. */
function clientProps(node: ReactNode): unknown[] {
	if (Array.isArray(node)) return node.flatMap(clientProps);
	if (!isValidElement<{ children?: ReactNode }>(node)) return [];
	const own = typeof node.type === "function" ? [node.props] : [];
	return [...own, ...clientProps(node.props.children)];
}

describe("서버에서 그린 코드 블록", () => {
	it("BLK-CSH-1 사전 로드 하이라이터로 서버에서 그린 HTML에 라이트/다크 문법 색과 줄 효과가 바로 담긴다", () => {
		const attrs = {
			lineNumbers: true,
			title: "src/a.ts",
			lines: [
				effect("highlight", 0, 1),
				effect("collapse", 1, 3),
				effect("plus", 2, 3),
				effect("highlight", 2, 3),
				effect("anchor", 2, 4, { id: "c1" }),
				effect("anchor", 2, 3, { id: "c2" }),
				effect("anchor", 0, 1, { id: "c1" }),
			],
		};
		const html = htmlOf(codeAs("b1", attrs, text("const a = 1;\nb();\nc();\nd();")));
		// BLK-CSH-1.1
		expect(html).toContain('<span data-token="" style="--shiki-light:#D73A49;--shiki-dark:#F97583">const</span>');
		// BLK-CSH-1.2
		expect(
			html.match(/<(?:details|summary|span id|span class="monti-block-code-line")[^>]*>|<\/(?:details|summary)>/g),
		).toEqual([
			'<span class="monti-block-code-line" data-line="1" data-effect="highlight">',
			'<details class="monti-block-code-collapse">',
			"<summary>",
			'<span class="monti-block-code-line" data-line="2">',
			"</summary>",
			'<span id="code-b1--c1" class="monti-block-code-line" data-line="3" data-effect="plus highlight" data-anchor="c1\nc2">',
			"</details>",
			'<span class="monti-block-code-line" data-line="4" data-anchor="c1">',
		]);
		const plain = codeAs("b1", {}, text("a\n"), text("b", { type: "bold" }));
		// BLK-CSH-1.2
		expect(htmlOf(plain, { code: PLAIN, scope: "글" }).match(/<figure[^>]*>|<code>.*<\/code>/gs)).toEqual([
			'<figure class="monti-block monti-block-code" data-code-block="b1" data-code-scope="글">',
			'<code><span class="monti-block-code-line"><span data-token="">a</span>\n</span>' +
				'<span class="monti-block-code-line"><strong><span data-token="">b</span></strong></span></code>',
		]);
		// BLK-CSH-1.1
		expect(htmlOf(plain, {}).includes("--shiki")).toBe(false);
		const styled = { ...PLAIN, lines: () => [[1, 2, 3].map((fontStyle) => ({ text: String(fontStyle), fontStyle }))] };
		// BLK-CSH-1.1
		expect(htmlOf(codeAs("b1", {}, text("123")), { code: styled }).match(/style="[^"]*"/g)).toEqual([
			'style="font-style:italic"',
			'style="font-weight:700"',
			'style="font-style:italic;font-weight:700"',
		]);

		const token = (value: string) => ({ text: value });
		const mark = (name: string, over: object, ...pieces: object[]) => ({
			mark: name,
			open: false,
			note: "",
			number: 0,
			...over,
			pieces,
		});
		const line = (number: number, ...pieces: object[]) => `${number}:${JSON.stringify(pieces)}`;
		const lines = [
			effect("collapse", 0, 5, { open: true }),
			effect("collapse", 1, 3),
			effect("collapse", 3, 4),
			effect("focus", 5, 7),
		];
		// BLK-CSH-1.2
		expect(outline(viewOf({ code: "a\nb\nc\nd\ne\nf\n", lines }).parts)).toEqual([
			`open[${line(1, token("a"))} shut[${line(2, token("b"))} ${line(3, token("c"))}] ${line(4, token("d"))} ${line(5, token("e"))}]`,
			line(6, token("f")),
			line(7),
		]);
		const named = [
			effect("focus", 0, 2, { id: "c1" }),
			effect("anchor", 0, 1),
			effect("anchor", 0, 1, { id: "" }),
			effect("anchor", 1, 2, { id: "c1" }),
		];
		// BLK-CSH-1.2
		expect(viewOf({ code: "a\nb", lines: named }).parts).toMatchObject([
			{ effects: ["focus"], anchors: [], opens: "" },
			{ effects: ["focus"], anchors: ["c1"], opens: "c1" },
		]);
		const [bold, tip] = [{ type: "bold" }, { type: "codeTip", text: "나" }];
		const rule = { scope: "document", flags: "" } as const;
		const marked = viewOf(
			{
				code: "abcdef\nghi\nj",
				content: [
					text("ab", bold),
					text("c", bold, tip),
					text("d", tip, { type: "codeFold", open: true }),
					text("ef\n", { type: "codeTip" }),
					text("ghi\nj", { type: "link" }),
				],
				rules: [
					{ ...rule, name: "codeTip", pattern: "a", attrs: { text: "가" } },
					{ ...rule, name: "italic", pattern: "f\\ng", attrs: { text: "기울임" } },
					{ ...rule, name: "codeTip", pattern: "h" },
					{ ...rule, name: "underline", pattern: "e" },
					{ ...rule, name: "codeTip", pattern: "i", attrs: { text: "나" } },
				],
			},
			[[{ text: "abcd", light: "#111" }, { text: "ef" }], [{ text: "어긋남" }]],
		);
		const colored = (value: string) => ({ text: value, light: "#111" });
		// BLK-CSH-1.2
		expect(outline(marked.parts)).toEqual([
			line(
				1,
				mark("codeTip", { note: "가", number: 1 }, mark("bold", {}, colored("a"))),
				mark("bold", {}, colored("b")),
				mark("codeTip", { note: "나", number: 2 }, mark("bold", {}, colored("c"))),
				mark("codeFold", { open: true }, mark("codeTip", { note: "나", number: 2 }, colored("d"))),
				mark("underline", {}, token("e")),
				mark("italic", {}, token("f")),
			),
			line(2, mark("italic", {}, token("g")), token("h"), mark("codeTip", { note: "나", number: 2 }, token("i"))),
			line(3, token("j")),
		]);
		const fold = { type: "codeFold" };
		const joined = [text("a", fold, tip), text("b", fold, tip, bold), text("c", tip, fold)];
		// BLK-CSH-1.2
		expect(outline(viewOf({ code: "abc", content: joined }).parts)).toEqual([
			line(
				1,
				mark("codeFold", {}, mark("codeTip", { note: "나", number: 1 }, token("a"), mark("bold", {}, token("b")))),
				mark("codeFold", {}, mark("codeTip", { note: "나", number: 1 }, token("c"))),
			),
		]);
		// BLK-CSH-1.2
		expect([marked.notes, marked.lineCount]).toEqual([["가", "나"], 3]);
	});

	it("BLK-CSH-2 서버 사전 하이라이트가 클라이언트 경계로 넘기는 속성에는 함수나 하이라이터 인스턴스가 섞이지 않는다", () => {
		const target = codeAs(
			"b1",
			{ title: "a.ts" },
			text("a", { type: "codeFold" }),
			text("b", { type: "codeTip", text: "설명" }),
			text("c", { type: "bold" }),
		);
		const { codeBlock: CodeBlock } = createComponents({ code });
		const props: BlockRenderProps<{ language?: string }, string> = {
			kind: "block",
			type: "codeBlock",
			attrs: {},
			children: "abc",
			block: target,
		};
		const passed = clientProps(CodeBlock(props)).filter((each) => typeof each === "object");
		const own = passed.filter((each) => JSON.stringify(each)?.match(/"(?:pieces|code)":/));
		// BLK-CSH-2.1
		expect(own.length).toBe(3);
		// BLK-CSH-2.1
		expect(own.map((each) => JSON.parse(JSON.stringify(each)))).toStrictEqual(own);
	});

	it("BLK-CSH-6 서버 HTML에 코드 안의 HTML 문자열이 태그로 실행되지 않고 평문으로 출력된다", () => {
		const evil = "<img src=x onerror=alert(1)>";
		const html = htmlOf(codeAs("b1", { title: evil }, text(evil, { type: "codeTip", text: evil })));
		// BLK-CSH-6.1
		expect([
			html.includes("<img"),
			html.replace(/<[^>]*>/g, "").split("&lt;img src=x onerror=alert(1)&gt;").length,
		]).toEqual([false, 5]);
	});
});
