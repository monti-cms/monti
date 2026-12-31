import type { EditorBlockComponentsFor, EditorMarkConfigsFor } from "@monti-cms/admin";
import type { RenderComponentsFor } from "@monti-cms/render";
import { describe, expect, it } from "vitest";
import * as admin from "../admin/index";
import * as chart from "../chart/index";
import * as root from "../index";
import * as react from "./index";

type Blocks = typeof root.blocks;
type Marks = typeof root.marks;

describe("진입점", () => {
	it("BLK-RCT-2 `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`이 `blocks`·`marks`·`components`(12키)·2B-1 기본 `editorComponents`·`editorMarks`(2종)와 모든 개별 공개 export를 계약에 맞게 내보낸다", () => {
		const shared: Partial<Record<string, unknown>> = react;
		// BLK-RCT-2.1
		expect(Object.entries(root).filter(([name, value]) => shared[name] !== value)).toEqual([]);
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
		// BLK-RCT-2.1
		expect(components).toEqual(own);
		// BLK-RCT-2.1
		expect(
			[...Object.values(own), react.parseColumnWidths, react.columnsGridTemplate].map((each) => typeof each),
		).toEqual(Array.from({ length: 14 }, () => "function"));

		// BLK-RCT-2.1
		expect(Object.keys(react).filter((name) => /^editor/i.test(name))).toEqual([]);

		const again: Partial<Record<string, unknown>> = admin;
		// BLK-RCT-2.2
		expect(Object.entries(react).filter(([name, value]) => again[name] !== value)).toEqual([]);
		const editorComponents = admin.editorComponents satisfies EditorBlockComponentsFor<Blocks>;
		// BLK-RCT-2.2
		expect(
			(["callout", "collapsible", "tabs", "tab", "columns", "column"] as const).map(
				(type) => typeof editorComponents[type],
			),
		).toEqual(Array.from({ length: 6 }, () => "function"));
		const editorMarks = admin.editorMarks satisfies EditorMarkConfigsFor<Marks>;
		// BLK-RCT-2.2
		expect(
			Object.entries(editorMarks).map(([type, { icon, label, Editor }]) => [
				type,
				Boolean(icon),
				label.length > 0,
				typeof Editor,
			]),
		).toEqual([
			["tooltip", true, true, "function"],
			["color", true, true, "function"],
		]);
	});

	it("BLK-VIS-3 `@monti-cms/blocks/chart`, `./react`, `./admin`이 Chart DSL과 비주얼 4종 컴포넌트·10종 에디터 UI 계약을 충족한다", () => {
		const names = [
			"parseChartDsl",
			"normalizeChartDsl",
			"chartErrorMessage",
			"CHART_TYPES",
			"CHART_THEME_TOKENS",
			"chartColor",
		];
		// BLK-VIS-3.1
		expect(Object.keys(chart).sort()).toEqual(names.sort());
		const shared: Partial<Record<string, unknown>> = react;
		// BLK-VIS-3.1
		expect(Object.entries(chart).filter(([name, value]) => shared[name] !== value)).toEqual([]);
		const { parsePath, normalizePath, buildTree, filesOf, ancestorsOf } = react;
		// BLK-VIS-3.1
		expect([parsePath, normalizePath, buildTree, filesOf, ancestorsOf].map((each) => typeof each)).toEqual(
			Array.from({ length: 5 }, () => "function"),
		);
		const editorComponents = admin.editorComponents satisfies EditorBlockComponentsFor<Blocks>;
		// BLK-VIS-3.2
		expect(Object.fromEntries(Object.entries(editorComponents).map(([type, each]) => [type, typeof each]))).toEqual({
			callout: "function",
			collapsible: "function",
			tabs: "function",
			tab: "function",
			columns: "function",
			column: "function",
			codeExplorer: "function",
			chart: "function",
			math: "function",
			mermaid: "function",
		});
	});
});
