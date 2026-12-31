import type { EditorBlockComponentsFor, EditorMarkConfigsFor } from "@monti-cms/admin";
import type { RenderComponentsFor } from "@monti-cms/render";
import { MessageSquareText, Palette } from "lucide-react";
import type { blocks } from "../../blocks";
import type { marks } from "../../marks";
import { Callout } from "./callout";
import { CalloutEditor } from "./callout-editor";
import { Collapsible } from "./collapsible";
import { CollapsibleEditor } from "./collapsible-editor";
import { ColorEditor } from "./color-editor";
import { ColorMark } from "./color-mark";
import { Column, Columns } from "./columns";
import { ColumnsEditor } from "./columns-editor";
import { ChartBlock, CodeExplorer, MathBlock, MermaidBlock } from "./source-blocks";
import { Tab } from "./tab";
import { Tabs } from "./tabs";
import { TabsEditor } from "./tabs-editor";
import { TooltipEditor } from "./tooltip-editor";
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

/** 본문에서 블록을 바로 고치는 컴포넌트. `<MontiAdmin />`의 `editorComponents`에 그대로 넘길 수 있다. */
export const editorComponents = {
	callout: CalloutEditor,
	collapsible: CollapsibleEditor,
	tabs: TabsEditor,
	tab: Tab,
	columns: ColumnsEditor,
	column: Column,
} satisfies EditorBlockComponentsFor<typeof blocks>;

/** 마크의 아이콘 · 이름 · 편집 UI. `<MontiAdmin />`의 `editorMarks`에 그대로 넘길 수 있다. */
export const editorMarks = {
	tooltip: { icon: MessageSquareText, label: "툴팁", Editor: TooltipEditor },
	color: { icon: Palette, label: "글자 색", Editor: ColorEditor },
} satisfies EditorMarkConfigsFor<typeof marks>;
