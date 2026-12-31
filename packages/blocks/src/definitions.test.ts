import { type Block, type Doc, type MontiConfig, validateDoc } from "@monti-cms/core";
import { readMarkdown, toMdx } from "@monti-cms/mdx";
import type { RenderComponentsFor } from "@monti-cms/render";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { block, code, holding, paragraph, pathsWithin, text, withoutIds } from "./__test__/docs";
import {
	blocks,
	CALLOUT_TONES,
	type CalloutTone,
	COLOR_NAMES,
	type ColorName,
	callout,
	chart,
	codeExplorer,
	codeFold,
	codeRef,
	codeTip,
	collapsible,
	color,
	column,
	columns,
	marks,
	math,
	mermaid,
	tab,
	tabs,
	tooltip,
} from "./index";

const MEDIA_ID = "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";

const body = () => paragraph(text("본문"));

describe("묶음과 상수", () => {
	it("BLK-PKG-1 전체 블록 10종과 마크 5종, 상수 목록을 빠짐없이 제공하고 각 정의에는 데이터 계약 항목만 담는다", () => {
		const ownBlocks: readonly unknown[] = [
			callout,
			tabs,
			tab,
			columns,
			column,
			collapsible,
			codeExplorer,
			math,
			mermaid,
			chart,
		];
		const ownMarks: readonly unknown[] = [tooltip, color, codeRef, codeTip, codeFold];
		const extraKeys = (definitions: readonly object[], allowed: readonly string[]) =>
			definitions.flatMap((definition) => Object.keys(definition).filter((key) => !allowed.includes(key)));

		// BLK-PKG-1.1
		expect(blocks.map((definition, index) => definition === ownBlocks[index])).toEqual(ownBlocks.map(() => true));
		// BLK-PKG-1.1
		expect(blocks.map(({ type }) => type)).toEqual([
			"callout",
			"tabs",
			"tab",
			"columns",
			"column",
			"collapsible",
			"codeExplorer",
			"math",
			"mermaid",
			"chart",
		]);
		// BLK-PKG-1.2
		expect(marks.map((definition, index) => definition === ownMarks[index])).toEqual(ownMarks.map(() => true));
		// BLK-PKG-1.2
		expect(marks.map(({ type }) => type)).toEqual(["tooltip", "color", "codeRef", "codeTip", "codeFold"]);
		// BLK-PKG-1.3
		expect({ CALLOUT_TONES, COLOR_NAMES }).toEqual({
			CALLOUT_TONES: ["note", "tip", "info", "warning", "danger"],
			COLOR_NAMES: ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"],
		});
		// BLK-PKG-1.4
		expect({
			blocks: extraKeys(blocks, ["type", "holds", "children", "attrs"]),
			marks: extraKeys(marks, ["type", "attrs"]),
		}).toEqual({ blocks: [], marks: [] });
	});

	it("BLK-PKG-2 공개 상수, 묶음 배열, 각 정의 객체와 자식 허용 목록은 실행 중 바꿀 수 없다", () => {
		const allowLists = blocks.flatMap((definition) => ("children" in definition ? [definition.children] : []));

		// BLK-PKG-2.1
		expect([CALLOUT_TONES, COLOR_NAMES, blocks, marks].map((list) => Object.isFrozen(list))).toEqual([
			true,
			true,
			true,
			true,
		]);
		// BLK-PKG-2.2
		expect({
			open: [...blocks, ...marks].filter((definition) => !Object.isFrozen(definition)).map(({ type }) => type),
			allowLists: allowLists.map((list) => Object.isFrozen(list)),
		}).toEqual({ open: [], allowLists: [true, true, true] });
	});
});

describe("문서 검증", () => {
	it("BLK-VAL-1 10종 블록과 2종 마크의 허용 속성과 구조를 모두 사용한 정상 문서는 문서 검증을 통과한다", () => {
		const tones = ["note", "tip", "info", "warning", "danger"];
		const names = ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"];
		const doc: Doc = {
			blocks: [
				...tones.map((tone) =>
					holding("callout", { tone, title: "제목", mediaId: MEDIA_ID, mediaIds: [MEDIA_ID] }, body()),
				),
				block("callout"),
				holding("tabs", { defaultValue: "npm" }, holding("tab", { label: "npm" }, body())),
				holding("tabs", undefined, holding("tab", { label: "" }, body())),
				holding("columns", { widths: "1fr 2fr" }, holding("column", undefined, body())),
				holding("columns", undefined, holding("column", undefined, body())),
				holding("collapsible", { title: "제목", defaultOpen: true }, body()),
				holding("collapsible", { title: "제목", defaultOpen: false }, body()),
				block("collapsible"),
				holding("codeExplorer", { open: "src/index.ts" }, code("let a = 1;")),
				holding("codeExplorer", undefined, code("let a = 1;")),
				...["math", "mermaid", "chart"].flatMap((type) => [block(type, { source: "x" }), block(type, { source: "" })]),
				paragraph(
					text("설명", { type: "tooltip", text: "뜻" }),
					...names.flatMap((name) => [
						text("글자", { type: "color", color: name }),
						text("바탕", { type: "color", background: name }),
						text("둘 다", { type: "color", color: name, background: name }),
					]),
				),
			],
		};

		// BLK-VAL-1.1
		expect(validateDoc(doc, { blocks, marks })).toEqual([]);
	});

	it("BLK-VAL-2 callout 톤과 color 마크에 허용 목록 밖의 값이나 프로토타입 속성 이름을 넣거나 색을 둘 다 비우면 거절한다", () => {
		const doc: Doc = {
			blocks: [
				block("callout", { tone: "unknown" }),
				block("callout", { tone: "__proto__" }),
				block("callout", { tone: "toString" }),
				paragraph(
					text("가", { type: "color", color: "black" }),
					text("나", { type: "color", background: "constructor" }),
					text("다", { type: "color" }),
				),
			],
		};

		const issues = validateDoc(doc, { blocks, marks });

		// BLK-VAL-2.1
		expect(pathsWithin(issues, 0, 3)).toEqual(["blocks[0].attrs", "blocks[1].attrs", "blocks[2].attrs"]);
		// BLK-VAL-2.2
		expect(pathsWithin(issues, 3, 1)).toEqual([
			"blocks[3].content[0].marks[0]",
			"blocks[3].content[1].marks[0]",
			"blocks[3].content[2].marks[0]",
		]);
	});

	it("BLK-VAL-3 필수 속성이 빠지거나 타입이 어긋난 블록과 마크는 거절한다", () => {
		const wrong: Block[] = [
			block("tab"),
			block("tab", { label: 1 }),
			...["math", "mermaid", "chart"].flatMap((type) => [block(type), block(type, { source: 1 })]),
			block("collapsible", { defaultOpen: "true" }),
			block("collapsible", { title: 1 }),
			block("callout", { title: 1 }),
			block("tabs", { defaultValue: 1 }),
			block("columns", { widths: 1 }),
			block("codeExplorer", { open: 1 }),
		];
		const doc: Doc = {
			blocks: [
				...wrong,
				paragraph(
					text("가", { type: "tooltip" }),
					text("나", { type: "tooltip", text: "" }),
					text("다", { type: "tooltip", text: 1 }),
				),
			],
		};

		const issues = validateDoc(doc, { blocks, marks });

		// BLK-VAL-3.1
		expect(pathsWithin(issues, 0, 14)).toEqual(Array.from({ length: 14 }, (_, index) => `blocks[${index}].attrs`));
		// BLK-VAL-3.2
		expect(pathsWithin(issues, 14, 1)).toEqual([
			"blocks[14].content[0].marks[0]",
			"blocks[14].content[1].marks[0]",
			"blocks[14].content[2].marks[0]",
		]);
	});

	it("BLK-VAL-4 자식 허용 목록과 콘텐츠 보유 규칙을 어긴 블록 구조는 거절한다", () => {
		const content = [text("글")];
		const doc: Doc = {
			blocks: [
				...["tabs", "columns", "codeExplorer"].map((type) => holding(type, undefined, body())),
				...["callout", "tabs", "columns", "column", "collapsible", "codeExplorer"].map((type) =>
					block(type, undefined, { content }),
				),
				block("tab", { label: "탭" }, { content }),
				...["math", "mermaid", "chart"].flatMap((type) => [
					block(type, { source: "x" }, { content }),
					block(type, { source: "x" }, { children: [body()] }),
				]),
			],
		};

		const issues = validateDoc(doc, { blocks, marks });

		// BLK-VAL-4.1
		expect(pathsWithin(issues, 0, 3)).toEqual([
			"blocks[0].children[0]",
			"blocks[1].children[0]",
			"blocks[2].children[0]",
		]);
		// BLK-VAL-4.2
		expect(pathsWithin(issues, 3, 7)).toEqual(Array.from({ length: 7 }, (_, index) => `blocks[${index + 3}].content`));
		// BLK-VAL-4.3
		expect(pathsWithin(issues, 10, 6)).toEqual([
			"blocks[10].content",
			"blocks[11].children",
			"blocks[12].content",
			"blocks[13].children",
			"blocks[14].content",
			"blocks[15].children",
		]);
	});
});

type Components = RenderComponentsFor<typeof blocks, typeof marks>;

/** `T`에서 빠뜨릴 수 없는 키. */
type RequiredKeys<T> = { [K in keyof T]-?: Partial<Pick<T, K>> extends Pick<T, K> ? never : K }[keyof T];

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** 컴포넌트가 받는 `attrs`의 타입. */
type AttrsOf<C> =
	Extract<C, (props: never) => unknown> extends (props: infer P) => unknown
		? P extends { attrs: infer A }
			? A
			: never
		: never;

type ExpectedTone = "note" | "tip" | "info" | "warning" | "danger";
type ExpectedColor = "gray" | "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink";

interface ExpectedAttrs {
	callout: { tone?: ExpectedTone; title?: string };
	tabs: { defaultValue?: string };
	tab: { label: string };
	columns: { widths?: string };
	column: Record<string, unknown>;
	collapsible: { title?: string; defaultOpen?: boolean };
	codeExplorer: { open?: string };
	math: { source: string };
	mermaid: { source: string };
	chart: { source: string };
	tooltip: { text: string };
	color: { color?: ExpectedColor; background?: ExpectedColor };
	codeRef: { block: string; anchor: string };
	codeTip: { text: string };
	codeFold: { open?: true };
}

describe("렌더러 · MDX 호환", () => {
	it("BLK-INT-1 @monti-cms/mdx 지원 경계 내의 10종 블록과 2종 마크 문서를 직렬화하고 다시 읽어도 정규화 이후 구조와 속성 타입이 그대로 유지된다", () => {
		const doc: Doc = {
			blocks: [
				holding("callout", { tone: "warning", title: '조심 "하세요"' }, body()),
				holding(
					"tabs",
					{ defaultValue: "pnpm" },
					holding("tab", { label: "npm" }, body()),
					holding("tab", { label: "pnpm" }, body()),
				),
				holding(
					"columns",
					{ widths: "1fr 2fr" },
					holding("column", undefined, body()),
					holding("column", undefined, body()),
				),
				holding("collapsible", { title: "펼침", defaultOpen: true }, body()),
				holding("collapsible", { title: "접힘", defaultOpen: false }, body()),
				holding("codeExplorer", { open: "src/index.ts" }, code("const a = { b: 1 };\nexport default a;")),
				block("math", { source: "\\frac{a}{b} = \\sum_{i=0}^{n} x_i" }),
				block("mermaid", { source: 'graph TD;\n  A["시작"] --> B{끝?};' }),
				block("chart", { source: "type: bar\n월, 방문\n1월, 10" }),
				paragraph(
					text("앞 "),
					text("설명", { type: "tooltip", text: "뜻풀이" }),
					text(" 가운데 "),
					text("색", { type: "color", color: "red", background: "yellow" }),
					text(" 뒤"),
				),
			],
		};

		const result = readMarkdown(toMdx(doc), { blocks, marks });

		// BLK-INT-1.1
		expect(result.kept).toEqual([]);
		// BLK-INT-1.2
		expect(validateDoc(result.doc, { blocks, marks })).toEqual([]);
		// BLK-INT-1.3
		expect(withoutIds(result.doc.blocks)).toEqual(withoutIds(doc.blocks));
	});

	it("BLK-INT-2 `@monti-cms/render`의 `RenderComponentsFor`에 `blocks`와 `marks`를 넘기면 10종 블록과 5종 마크의 키와 속성 타입이 정확히 추론된다", () => {
		const components = {
			callout: ({ attrs }) => `${attrs.tone}${attrs.title}`,
			tabs: ({ attrs }) => attrs.defaultValue,
			tab: ({ attrs }) => attrs.label,
			columns: ({ attrs }) => attrs.widths,
			column: ({ children }) => children,
			collapsible: ({ attrs }) => (attrs.defaultOpen ? attrs.title : null),
			codeExplorer: ({ attrs }) => attrs.open,
			math: ({ attrs }) => attrs.source,
			mermaid: ({ attrs }) => attrs.source,
			chart: ({ attrs }) => attrs.source,
			tooltip: ({ attrs }) => attrs.text,
			color: ({ attrs }) => `${attrs.color}${attrs.background}`,
			codeRef: ({ attrs }) => `${attrs.block}${attrs.anchor}`,
			codeTip: ({ attrs }) => attrs.text,
			codeFold: ({ attrs }) => String(attrs.open),
		} satisfies Components;
		// 아래 값들의 타입은 추론한 타입이 기대와 다르면 `false`가 되어 타입 검사가 실패한다.
		const config = { name: "site", blocks, marks } satisfies MontiConfig;
		const sameExportedTypes: [Equal<CalloutTone, ExpectedTone>, Equal<ColorName, ExpectedColor>] = [true, true];
		const sameKeys: Equal<RequiredKeys<Components>, keyof ExpectedAttrs> = true;
		const sameAttrs: { [K in keyof ExpectedAttrs]: Equal<AttrsOf<Components[K]>, ExpectedAttrs[K]> } = {
			callout: true,
			tabs: true,
			tab: true,
			columns: true,
			column: true,
			collapsible: true,
			codeExplorer: true,
			math: true,
			mermaid: true,
			chart: true,
			tooltip: true,
			color: true,
			codeRef: true,
			codeTip: true,
			codeFold: true,
		};

		const types = [...blocks, ...marks].map(({ type }) => type);

		// BLK-INT-2.1
		expect({
			sameKeys,
			sameExportedTypes,
			configBound: config.blocks === blocks && config.marks === marks,
			attrs: Object.keys(sameAttrs),
			components: Object.keys(components),
		}).toEqual({
			sameKeys: true,
			sameExportedTypes: [true, true],
			configBound: true,
			attrs: types,
			components: types,
		});
	});

	it("BLK-INT-3 개별 정의의 attrs 스키마를 확장해 새 블록 정의를 만들어도 문서 검증과 함께 동작한다", () => {
		const extendedCallout = { ...callout, attrs: callout.attrs.extend({ badge: z.string().optional() }) };
		const doc: Doc = { blocks: [block("callout", { badge: "새 글" }), block("callout", { badge: 1 })] };

		const issues = validateDoc(doc, { blocks: [extendedCallout] });

		// BLK-INT-3.1
		expect(pathsWithin(issues, 0, 1)).toEqual([]);
		// BLK-INT-3.2
		expect(issues.map((issue) => issue.path)).toEqual(["blocks[1].attrs"]);
	});
});
