import type { EditorBlockComponentsFor, EditorMarkConfigsFor } from "@monti-cms/admin";
import { Code2, FoldHorizontal, MessageSquareText, Palette } from "lucide-react";
import type { blocks } from "../../blocks";
import type { marks } from "../../marks";
import { Column } from "../../react/ui/columns";
import { Tab } from "../../react/ui/tab";
import { brokenRefIssues } from "../model/code-refs";
import { canLinkCode } from "../model/editor-settings";
import { CalloutEditor } from "./callout-editor";
import { ChartEditor } from "./chart-editor";
import { pickCodeLine } from "./code/use-line-links";
import { CodeExplorerEditor } from "./code-explorer-editor";
import { CodeRefCard } from "./code-ref-card";
import { CodeRefDraftView, CodeRefReadView } from "./code-ref-views";
import { CollapsibleEditor } from "./collapsible-editor";
import { ColorEditor } from "./color-editor";
import { ColumnsEditor } from "./columns-editor";
import { MathEditor } from "./math-editor";
import { MermaidEditor } from "./mermaid-editor";
import { TabsEditor } from "./tabs-editor";
import { TooltipEditor } from "./tooltip-editor";

/** 본문에서 블록을 바로 고치는 컴포넌트. `<MontiAdmin />`의 `editorComponents`에 그대로 넘길 수 있다. */
export const editorComponents = {
	callout: CalloutEditor,
	collapsible: CollapsibleEditor,
	tabs: TabsEditor,
	tab: Tab,
	columns: ColumnsEditor,
	column: Column,
	codeExplorer: CodeExplorerEditor,
	chart: ChartEditor,
	math: MathEditor,
	mermaid: MermaidEditor,
} satisfies EditorBlockComponentsFor<typeof blocks>;

/** 마크의 아이콘 · 이름 · 편집 UI와 걸 수 있는 곳. 코드 안의 마크는 `codeEditor`가 고친다. `<MontiAdmin />`의 `editorMarks`에 그대로 넘길 수 있다. */
export const editorMarks = {
	tooltip: { icon: MessageSquareText, label: "툴팁", Editor: TooltipEditor },
	color: { icon: Palette, label: "글자 색", Editor: ColorEditor },
	codeRef: {
		icon: Code2,
		label: "코드 연결",
		available: canLinkCode,
		onAction: pickCodeLine,
		Card: CodeRefCard,
		DraftView: CodeRefDraftView,
		ReadView: CodeRefReadView,
		diagnose: brokenRefIssues,
	},
	codeTip: { icon: MessageSquareText, label: "코드 툴팁", scope: "code" },
	codeFold: { icon: FoldHorizontal, label: "글자 접기", scope: "code" },
} satisfies EditorMarkConfigsFor<typeof marks>;
