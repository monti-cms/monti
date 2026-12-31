import type { EditorBlockComponentsFor, EditorMarkConfigsFor } from "@monti-cms/admin";
import type { RenderComponentsFor } from "@monti-cms/render";
import { describe, expect, it } from "vitest";
import * as admin from "../admin/index";
import * as chart from "../chart/index";
import * as root from "../index";
import * as react from "./index";

type Blocks = typeof root.blocks;
type Marks = typeof root.marks;
type Exports = Partial<Record<string, unknown>>;

/** `of`의 export 가운데 `entry`가 같은 참조로 내보내지 않는 것의 이름. */
const missingFrom = (entry: Exports, of: object) =>
	Object.entries(of).flatMap(([name, value]) => (entry[name] === value ? [] : [name]));
const kindsOf = (values: object) => Object.values(values).map((each) => typeof each);
const functions = (count: number) => Array.from({ length: count }, () => "function");

describe("진입점", () => {
	it("BLK-EXP-1 `@monti-cms/blocks/react`가 정의·컴포넌트·헬퍼를 계약에 맞게 내보낸다", () => {
		// BLK-EXP-1.1
		expect(missingFrom(react, root)).toEqual([]);
		const components = react.components satisfies RenderComponentsFor<Blocks, Marks>;
		const own = {
			callout: react.Callout,
			tabs: react.Tabs,
			tab: react.Tab,
			columns: react.Columns,
			column: react.Column,
			collapsible: react.Collapsible,
			codeExplorer: react.CodeExplorer,
			math: react.MathBlock,
			mermaid: react.MermaidBlock,
			chart: react.ChartBlock,
			tooltip: react.TooltipMark,
			color: react.ColorMark,
		};
		// BLK-EXP-1.2
		expect(components).toMatchObject(own);
		// BLK-EXP-1.2
		expect(kindsOf({ ...own, parse: react.parseColumnWidths, template: react.columnsGridTemplate })).toEqual(
			functions(14),
		);
		// BLK-EXP-1.2
		expect(Object.keys(react).filter((name) => /^editor/i.test(name))).toEqual([]);
	});

	it("BLK-EXP-2 `@monti-cms/blocks/admin`이 공용 export와 에디터 전용 컴포넌트·마크 구성을 내보낸다", () => {
		// BLK-EXP-2.1
		expect(missingFrom(admin, react)).toEqual([]);
		const editorComponents = admin.editorComponents satisfies EditorBlockComponentsFor<Blocks>;
		const { callout, collapsible, tabs, tab, columns, column } = editorComponents;
		// BLK-EXP-2.2
		expect(kindsOf({ callout, collapsible, tabs, tab, columns, column })).toEqual(functions(6));
		const { tooltip, color, codeRef, codeTip, codeFold } = admin.editorMarks satisfies EditorMarkConfigsFor<Marks>;
		// BLK-EXP-2.3
		expect(
			Object.entries({ tooltip, color }).map(([type, { icon, label, Editor }]) => [
				type,
				Boolean(icon),
				label.length > 0,
				typeof Editor,
			]),
		).toEqual([
			["tooltip", true, true, "function"],
			["color", true, true, "function"],
		]);
		const { icon, label, ...ways } = codeRef;
		// BLK-EXP-2.3
		expect([Boolean(icon), label.length > 0]).toEqual([true, true]);
		// BLK-EXP-2.3
		expect(Object.fromEntries(Object.entries(ways).map(([name, each]) => [name, typeof each]))).toEqual({
			available: "function",
			onAction: "function",
			Card: "function",
			DraftView: "function",
			ReadView: "function",
			diagnose: "function",
		});
		// BLK-EXP-2.3
		expect([codeTip.scope, codeFold.scope]).toEqual(["code", "code"]);
	});

	it("BLK-CMK-4 블로그와 관리자 진입점이 코드 블록과 코드 마크를 포함한 16개 컴포넌트와 팩토리를 내보낸다", () => {
		const components = react.components satisfies RenderComponentsFor<Blocks, Marks>;
		const custom = [...root.blocks, ...root.marks].map(({ type }) => type);
		// BLK-CMK-4.1
		expect(Object.keys(components).sort()).toEqual([...custom, "codeBlock"].sort());
		// BLK-CMK-4.1
		expect([kindsOf(components), components.codeBlock, components.codeRef]).toEqual([
			functions(16),
			react.CodeBlock,
			react.CodeRef,
		]);
		const { CodeBlock, CodeRef, createCodeBlock, createComponents } = react;
		const own = { CodeBlock, CodeRef, createCodeBlock, createComponents };
		// BLK-CMK-4.2
		expect([kindsOf(own), missingFrom(admin, own)]).toEqual([functions(4), []]);
	});

	it("BLK-VEX-1 `@monti-cms/blocks/chart`와 `@monti-cms/blocks/react`가 Chart DSL과 파일 트리 함수를 계약대로 내보낸다", () => {
		// BLK-VEX-1.1
		expect(Object.keys(chart).sort()).toEqual([
			"CHART_THEME_TOKENS",
			"CHART_TYPES",
			"chartColor",
			"chartErrorMessage",
			"normalizeChartDsl",
			"parseChartDsl",
		]);
		// BLK-VEX-1.1
		expect(missingFrom(react, chart)).toEqual([]);
		const { parsePath, normalizePath, buildTree, filesOf, ancestorsOf } = react;
		// BLK-VEX-1.2
		expect(kindsOf({ parsePath, normalizePath, buildTree, filesOf, ancestorsOf })).toEqual(functions(5));
	});

	it("BLK-VEX-2 `@monti-cms/blocks/admin`이 10종 블록 전체의 에디터 컴포넌트를 내보낸다", () => {
		const editorComponents = admin.editorComponents satisfies EditorBlockComponentsFor<Blocks>;
		// BLK-VEX-2.1
		expect(Object.keys(editorComponents).sort()).toEqual([
			"callout",
			"chart",
			"codeExplorer",
			"collapsible",
			"column",
			"columns",
			"math",
			"mermaid",
			"tab",
			"tabs",
		]);
		// BLK-VEX-2.1
		expect(kindsOf(editorComponents)).toEqual(functions(10));
	});
});
