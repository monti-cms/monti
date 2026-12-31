import type { Block } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { block, holding, paragraph, text } from "../__test__/docs";
import { brokenCodeRefs, codeBlocksByRef, codeLineId, resolveCodeRef } from "./index";

/** `start`번째 줄부터 `end`번째 줄 앞까지 `c1`이라 부르는 네 줄의 코드 블록. */
const anchored = (id: string, start: number, end: number): Block => ({
	id,
	type: "codeBlock",
	attrs: { lines: [{ name: "anchor", start, end, attrs: { id: "c1" } }] },
	content: [text("a\nb\nc\nd")],
});
const ref = (target: string, anchor = "c1") => text("연결", { type: "codeRef", block: target, anchor });
/** `inner`를 `levels`개의 상자로 감싼 블록. */
const nested = (inner: Block, levels: number) =>
	Array.from({ length: levels }).reduce<Block>((child) => holding("callout", undefined, child), inner);

describe("코드 연결", () => {
	it("BLK-CLK-1 최상위·중첩·주석 앵커와 번역 매핑의 코드 링크를 실제 블록과 줄 범위로 해석한다", () => {
		const commented: Block = {
			id: "b2",
			type: "codeBlock",
			attrs: { language: "ts" },
			content: [text('a\n// @line anchor {0-0} id="c2"\nb\n// @line plus\nc')],
		};
		const doc = {
			blocks: [
				anchored("b1", 0, 2),
				holding("callout", undefined, commented),
				anchored("b_tr", 1, 4),
				paragraph(ref("b1")),
			],
		};
		const blocks = codeBlocksByRef(doc, { blockLinks: { b_src: "b_tr" } });
		// BLK-CLK-1.1
		expect(
			[
				{ block: "b1", anchor: "c1" },
				{ block: "b2", anchor: "c2" },
				{ block: "b_src", anchor: "c1" },
			].map((each) => resolveCodeRef(blocks, each)),
		).toEqual([
			{ block: "b1", anchor: "c1", start: 0, end: 2 },
			{ block: "b2", anchor: "c2", start: 1, end: 2 },
			{ block: "b_tr", anchor: "c1", start: 1, end: 4 },
		]);
		// BLK-CLK-1.1
		expect([...blocks.keys()]).toEqual(["b1", "b2", "b_tr", "b_src"]);
		const [first] = anchored("b1", 0, 1).attrs?.lines as object[];
		const [second] = anchored("b1", 2, 3).attrs?.lines as object[];
		const others = [
			{ name: "plus", start: 3, end: 4, attrs: { id: "c1" } },
			{ name: "anchor", start: 0, end: 1 },
		];
		const twice = { ...anchored("b1", 0, 1), attrs: { lines: [...others, first, second] } };
		// BLK-CLK-1.1
		expect(
			resolveCodeRef(codeBlocksByRef({ blocks: [twice, anchored("b1", 3, 4)] }), { block: "b1", anchor: "c1" }),
		).toEqual({ block: "b1", anchor: "c1", start: 0, end: 1 });
	});

	it("BLK-CLK-2 문서에 원래 블록 ID가 직접 있으면 번역 매핑보다 직접 블록을 우선한다", () => {
		const blocks = codeBlocksByRef(
			{ blocks: [anchored("b_tr", 2, 3), anchored("b1", 0, 1)] },
			{ blockLinks: { b1: "b_tr" } },
		);
		// BLK-CLK-2.1
		expect(resolveCodeRef(blocks, { block: "b1", anchor: "c1" })).toEqual({
			block: "b1",
			anchor: "c1",
			start: 0,
			end: 1,
		});
	});

	it("BLK-CLK-3 대상이 없는 끊긴 링크와 프로토타입 키를 찾고 32단계를 넘는 중첩에서도 안전하게 멈춘다", () => {
		const blockLinks = Object.assign(Object.create({ inherited: "b1" }), { b_src: "b_none" });
		const words = paragraph(
			text("글", { type: "bold" }),
			ref("b1"),
			ref("b0"),
			ref("b1", "c9"),
			{ type: "hardBreak" },
			ref("b_src"),
			ref("toString"),
			ref("inherited"),
			text("빈 연결", { type: "codeRef" }),
		);
		const table = block("table", { rows: [[[ref("b1"), ref("b7")]]] });
		const doc = {
			blocks: [
				anchored("b1", 0, 1),
				words,
				table,
				block("divider"),
				{ ...paragraph(ref("b8")), id: "p8", attrs: { rows: [] } },
			],
		};
		// BLK-CLK-3.1
		expect(brokenCodeRefs(doc, { blockLinks })).toEqual([
			{ block: words.id, ref: { block: "b0", anchor: "c1" } },
			{ block: words.id, ref: { block: "b1", anchor: "c9" } },
			{ block: words.id, ref: { block: "b_src", anchor: "c1" } },
			{ block: words.id, ref: { block: "toString", anchor: "c1" } },
			{ block: words.id, ref: { block: "inherited", anchor: "c1" } },
			{ block: words.id, ref: { block: "", anchor: "" } },
			{ block: table.id, ref: { block: "b7", anchor: "c1" } },
			{ block: "p8", ref: { block: "b8", anchor: "c1" } },
		]);
		const deep = { blocks: [nested(anchored("in", 0, 1), 31), nested(anchored("out", 0, 1), 32)] };
		// BLK-CLK-3.2
		expect([...codeBlocksByRef(deep).keys()]).toEqual(["in"]);
		// BLK-CLK-3.2
		expect(brokenCodeRefs({ blocks: [nested(paragraph(ref("b0")), 5000)] })).toEqual([]);
	});

	it("BLK-CLK-4 줄 ID 생성 함수는 서로 다른 블록·앵커 쌍과 고립 서로게이트에서도 충돌이나 예외를 내지 않는다", () => {
		// BLK-CLK-4.1
		expect([
			codeLineId("a-b", "c"),
			codeLineId("a", "b-c"),
			codeLineId("a--b", "c"),
			codeLineId("a~002d", "Z_9"),
		]).toEqual(["code-a~002db--c", "code-a--b~002dc", "code-a~002d~002db--c", "code-a~007e002d--Z_9"]);
		// BLK-CLK-4.2
		expect([codeLineId("\uD800", "c1"), codeLineId("😀", "줄")]).toEqual(["code-~d800--c1", "code-~d83d~de00--~c904"]);
	});
});
