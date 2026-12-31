import type { RenderComponentsFor } from "@monti-cms/render";
import type { blocks } from "../../blocks";
import type { marks } from "../../marks";
import { Callout } from "./callout";
import { Collapsible } from "./collapsible";
import { ColorMark } from "./color-mark";
import { Column, Columns } from "./columns";
import { ChartBlock, CodeExplorer, MathBlock, MermaidBlock } from "./source-blocks";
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
} satisfies RenderComponentsFor<typeof blocks, typeof marks>;
