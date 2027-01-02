import { MontiDoc } from "@monti-cms/render";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { block, code, codeAs, holding, paragraph, text } from "../__test__/docs";
import { english } from "./__test__/locale";
import { type BlockLabels, type CreateComponentsOptions, createCodeBlock, createComponents } from "./index";

const chart = (type: string) =>
	block("chart", {
		source:
			type === "pie"
				? "chart pie\nlabel city\nvalue count\ndata\ncity | count\nA | 0"
				: `chart ${type}\nx city\nseries count | Count | chart-1\ndata\ncity | count\nA | 1`,
	});

const document = () => ({
	blocks: [
		holding("collapsible", {}, paragraph(text("Content"))),
		holding("collapsible", { title: "Authored title" }, paragraph(text("Body"))),
		holding(
			"tabs",
			{ defaultValue: "탭 2" },
			holding("tab", { label: "Authored tab" }, paragraph(text("Panel 1"))),
			holding("tab", { label: "" }, paragraph(text("Panel 2"))),
		),
		codeAs("code", {}, text("const ", { type: "codeFold" }), text("value", { type: "codeTip", text: "Authored note" })),
		holding("codeExplorer", {}, code("const x=1", "src/a.ts")),
		...["bar", "line", "area", "pie"].map(chart),
		block("chart", { source: "bad chart" }),
	],
});

const fixture = document();
const render = (options?: CreateComponentsOptions) =>
	renderToStaticMarkup(createElement(MontiDoc, { doc: fixture, components: createComponents(options) }));

const ownWords = (html: string) =>
	["Authored title", "Authored tab", "Authored note", "value", "src/a.ts", "Count"].map((word) => html.includes(word));

it("BLK-LBL-1 공개 블록의 문구를 언어별로 지정해도 글과 기존 선택은 그대로다", () => {
	const ko = render();
	const en = render({ labels: english });
	const partial = render({ labels: { copy: "Copy only" } });
	const unsafe: BlockLabels = { collapsibleTitle: "<img src=x onerror=alert(1)>" };
	const safeHtml = render({ labels: unsafe });
	const onlyCode = renderToStaticMarkup(
		createElement(MontiDoc, {
			doc: { blocks: [code("x")] },
			components: { codeBlock: createCodeBlock(undefined, undefined, english) },
		}),
	);
	// BLK-LBL-1.1
	expect([
		...[
			"Expand",
			"Tab 2",
			"Copy code",
			"Expand folded text",
			"Code notes",
			"Hide file tree",
			"Files",
			"Bar chart",
			"Line chart",
			"Area chart",
			"Pie chart",
			"No data to display",
			"Line 1: Expected chart type",
		].map((label) => en.includes(label)),
		!safeHtml.includes("<img"),
		safeHtml.includes("&lt;img"),
		onlyCode.includes('aria-label="Copy code"'),
	]).toEqual(Array.from({ length: 16 }, () => true));
	// BLK-LBL-1.2
	expect([
		ko.includes('aria-label="코드 복사"'),
		ko.includes("펼치기"),
		ko.includes("탭 2"),
		partial.includes('aria-label="Copy only"'),
		partial.includes("탭 2"),
		partial.includes("펼치기"),
		render() === ko,
	]).toEqual([true, true, true, true, true, true, true]);
	// BLK-LBL-1.3
	expect([
		ownWords(ko),
		ownWords(en),
		ko.match(/aria-selected="true"[^>]*>(.*?)<\/button>/)?.[1],
		en.match(/aria-selected="true"[^>]*>(.*?)<\/button>/)?.[1],
	]).toEqual([Array(6).fill(true), Array(6).fill(true), "탭 2", "Tab 2"]);
});
