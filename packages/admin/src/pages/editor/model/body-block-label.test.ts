import { describe, expect, it } from "vitest";
import type { Block } from "../../../data/types.ts";
import { ko } from "../../../shared/i18n/ko.ts";
import { describeBodyBlock, placedBlocks } from "./body-block-label.ts";

const names = {
	body: ko.editor.translation.issues.body,
	heading: ko.editor.toolbar.heading,
	items: ko.editor.slash.items,
};
const text = (value: string) => ({ type: "text" as const, text: value });
const block = (type: string, rest: Partial<Block> = {}): Block => ({ id: "leaf", type, ...rest });
const paragraph = (value: string) => block("paragraph", { content: [text(value)] });
const holding = (type: string, ...children: Block[]): Block => ({ id: `in-${type}`, type, children });

/** 본문이 `root` 하나일 때 `leaf` 블록의 이름과 설명. */
function rowOf(root: Block) {
	const placed = placedBlocks([root]).get("leaf");
	if (!placed) throw new Error("leaf 블록이 없다");
	const { label, detail } = describeBodyBlock(placed, names);
	return [label, detail];
}

describe("확인할 일의 본문 블록 이름", () => {
	it("맨 바깥 문단과 모르는 블록은 `본문`이고, 빈 문단은 설명이 없다", () => {
		const callout = block("callout", { content: [text("알림")] });
		expect([paragraph("  첫 문단 "), paragraph(" "), callout].map(rowOf)).toEqual([
			["본문", "첫 문단"],
			["본문", undefined],
			["본문", "알림"],
		]);
	});

	it("제목은 단계까지, 각주와 코드 블록은 종류를 붙이고, 코드는 비어 있지 않은 첫 줄을 보인다", () => {
		const blocks = [
			block("heading", { attrs: { level: 3 }, content: [text("소제목")] }),
			block("heading"),
			block("footnote", { content: [text("출처")] }),
			block("codeBlock", { content: [text("\n  const a = 1;\nreturn a;")] }),
		];
		expect(blocks.map(rowOf)).toEqual([
			["본문 · 제목 3", "소제목"],
			["본문 · 제목 2", undefined],
			["본문 · 각주", "출처"],
			["본문 · 코드 블록", "const a = 1;"],
		]);
	});

	it("인용과 목록 안의 문단은 가장 가까운 쪽의 이름을 붙이고, 제 이름이 있는 블록은 제 이름을 쓴다", () => {
		const item = holding("listItem", paragraph("항목"));
		const blocks = [
			holding("quote", paragraph("인용문")),
			holding("checklist", item),
			holding("bulletList", item),
			holding("orderedList", item),
			holding("quote", holding("bulletList", item)),
			holding("quote", block("image")),
		];
		expect(blocks.map(rowOf)).toEqual([
			["본문 · 인용", "인용문"],
			["본문 · 할 일 목록", "항목"],
			["본문 · 목록", "항목"],
			["본문 · 번호 목록", "항목"],
			["본문 · 목록", "항목"],
			["본문 · 이미지", undefined],
		]);
	});

	it("이미지는 캡션과 대체 글 차례로, 파일은 적힌 이름을 보이고, 없으면 설명이 없다", () => {
		const blocks = [
			block("image", { attrs: { caption: "캡션", alt: "대체 글" } }),
			block("image", { attrs: { caption: " ", alt: "대체 글" } }),
			block("image", { attrs: { mediaId: "m-1" } }),
			block("file", { attrs: { label: "안내서.pdf" } }),
			block("file", { attrs: { name: "a.zip" } }),
			block("file", { attrs: { filename: "b.zip" } }),
			block("file", { attrs: { mediaId: "m-1" } }),
		];
		expect(blocks.map(rowOf)).toEqual([
			["본문 · 이미지", "캡션"],
			["본문 · 이미지", "대체 글"],
			["본문 · 이미지", undefined],
			["본문 · 파일", "안내서.pdf"],
			["본문 · 파일", "a.zip"],
			["본문 · 파일", "b.zip"],
			["본문 · 파일", undefined],
		]);
	});

	it("표는 비어 있지 않은 첫 칸의 글을 보이고, 모두 비었으면 설명이 없다", () => {
		const filled = block("table", { attrs: { rows: [[[], [text("둘째 칸")]], [[text("셋째")]]] } });
		const empty = block("table", { attrs: { rows: [[[]]] } });
		expect([filled, empty].map(rowOf)).toEqual([
			["본문 · 표", "둘째 칸"],
			["본문 · 표", undefined],
		]);
	});

	it("안에 블록을 품은 블록은 제 이름과 안의 첫 글로 부른다", () => {
		const first = { ...paragraph("첫 항목"), id: "p" };
		const list = { ...holding("bulletList", holding("listItem", first)), id: "leaf" };
		const nestedImage = {
			id: "leaf",
			type: "quote",
			children: [{ id: "i", type: "image", attrs: { caption: "캡션" } }],
		};
		const nestedTable = {
			id: "leaf",
			type: "quote",
			children: [{ id: "t", type: "table", attrs: { rows: [[[text("표 칸")]]] } }],
		};
		expect([rowOf(list), rowOf(nestedImage), rowOf(nestedTable)]).toEqual([
			["본문 · 목록", "첫 항목"],
			["본문 · 인용", undefined],
			["본문 · 인용", undefined],
		]);
	});
});
