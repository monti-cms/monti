import type { RenderComponentsFor } from "@monti-cms/render";
import type { blocks } from "../../blocks";
import type { codeMarks, marks } from "../../marks";
import { Callout } from "./callout";
import { ChartBlock } from "./chart-block";
import { CodeBlock } from "./code-block";
import { CodeExplorer } from "./code-explorer";
import { CodeFoldMark } from "./code-leaves";
import { CodeRef } from "./code-ref";
import { Collapsible } from "./collapsible";
import { ColorMark } from "./color-mark";
import { Column, Columns } from "./columns";
import { MathBlock } from "./math-block";
import { MermaidBlock } from "./mermaid-block";
import { Tab } from "./tab";
import { Tabs } from "./tabs";
import { TooltipMark } from "./tooltip-mark";

/** 블록과 마크를 그리는 컴포넌트 전체. `<MontiDoc />`과 `<MontiAdmin />`의 `components`에 그대로 넘길 수 있다. */
export const components = {
	callout: Callout,
	tabs: Tabs,
	tab: Tab,
	columns: Columns,
	column: Column,
	collapsible: Collapsible,
	codeExplorer: CodeExplorer,
	math: MathBlock,
	mermaid: MermaidBlock,
	chart: ChartBlock,
	tooltip: TooltipMark,
	color: ColorMark,
	codeBlock: CodeBlock,
	codeRef: CodeRef,
	codeTip: TooltipMark,
	codeFold: CodeFoldMark,
} satisfies RenderComponentsFor<typeof blocks, readonly [...typeof marks, ...typeof codeMarks]>;
