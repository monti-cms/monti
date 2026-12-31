import { type Doc, validateDoc } from "@monti-cms/core";
import { readMarkdown, toMdx } from "@monti-cms/mdx";
import { describe, expect, it } from "vitest";
import { paragraph, text, withoutIds } from "./__test__/docs";
import * as admin from "./admin/index";
import { blocks, codeFold, codeMarks, codeRef, codeTip, color, marks, tooltip } from "./index";
import * as react from "./react/index";

const options = { blocks, marks: [...marks, ...codeMarks] };
/** 코드 전용 마크 3종을 모두 쓴 글. */
const doc = (): Doc => ({
	blocks: [
		paragraph(
			text("연결", { type: "codeRef", block: "b1", anchor: "c1" }),
			text("설명", { type: "codeTip", text: "설명" }),
			text("펼친 글자", { type: "codeFold", open: true }),
			text("접은 글자", { type: "codeFold" }),
		),
	],
});

describe("코드 전용 마크", () => {
	it("BLK-CMK-1 코드 전용 마크 3종을 기존 마크 묶음과 분리해 동결된 묶음으로 제공한다", () => {
		// BLK-CMK-1.1
		expect(marks).toEqual([tooltip, color]);
		// BLK-CMK-1.2
		expect(codeMarks.map((each, index) => each === [codeRef, codeTip, codeFold][index])).toEqual([true, true, true]);
		// BLK-CMK-1.2
		expect(codeMarks.map(({ type }) => type)).toEqual(["codeRef", "codeTip", "codeFold"]);
		// BLK-CMK-1.3
		expect([codeMarks, ...codeMarks].map(Object.isFrozen)).toEqual([true, true, true, true]);
		// BLK-CMK-1.4
		for (const entry of [react, admin])
			expect([
				entry.codeMarks === codeMarks,
				entry.codeRef === codeRef,
				entry.codeTip === codeTip,
				entry.codeFold === codeFold,
			]).toEqual([true, true, true, true]);
	});

	it("BLK-CMK-2 유효한 코드 전용 마크 3종은 문서 검증을 통과한다", () => {
		// BLK-CMK-2.1
		expect(validateDoc(doc(), options)).toEqual([]);
	});

	it("BLK-CMK-3 코드 전용 마크 3종은 MDX로 직렬화하고 다시 읽어도 속성 값과 타입이 유지된다", () => {
		const { doc: read, kept } = readMarkdown(toMdx(doc()), options);
		// BLK-CMK-3.1
		expect(kept).toEqual([]);
		// BLK-CMK-3.2
		expect(validateDoc(read, options)).toEqual([]);
		// BLK-CMK-3.3
		expect(withoutIds(read.blocks)).toEqual(withoutIds(doc().blocks));
	});

	it("BLK-CMK-5 필수 속성이 비어 있거나 허용되지 않은 값을 넣은 코드 전용 마크는 거절한다", () => {
		const wrong = [
			{ type: "codeRef", block: "", anchor: "c1" },
			{ type: "codeRef", block: "b1" },
			{ type: "codeRef", block: "b1", anchor: "" },
			{ type: "codeTip" },
			{ type: "codeTip", text: "" },
			{ type: "codeFold", open: false },
			{ type: "codeFold", open: "true" },
		];
		const issues = validateDoc({ blocks: [paragraph(...wrong.map((mark) => text("글자", mark)))] }, options);
		const reported = wrong.map((_, index) =>
			issues.some(({ path }) => path.startsWith(`blocks[0].content[${index}].marks[0]`)),
		);
		// BLK-CMK-5.1
		expect(reported).toEqual(wrong.map(() => true));
	});
});
