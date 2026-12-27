import type { Meta, StoryObj } from "@storybook/react-vite";
import { SheetPage, StorySheet } from "./sheet-kit.tsx";
import { ALL_STORY_MODULES, SHEET_MODES } from "./sheet-registry.ts";

// AI 시트: 제목이 AI/로 시작하는 스토리를 한 장에 늘어놓는다.
// 밝게 · 어둡게 두 장으로 견준다. 상태를 더하려면 시트가 아니라 그 부품의 스토리에 더한다.
const meta: Meta = {
	title: "Overview/AI",
	// 시트는 두 장(밝게·어둡게)으로 견주는 그림이라 부품 문서 쪽을 만들지 않는다.
	tags: ["!autodocs"],
	parameters: { layout: "padded" },
};
export default meta;

/** 사이드바 차례(.storybook의 storySort)와 같다. */
const ORDER = [
	"AiMark",
	"Proposal",
	"ProposalCard",
	"Suggestion",
	"ToolApprovalCard",
	"AIChatPanel",
	"ChatInput",
	"ChatThread",
	"ChatMarkdown",
	"ConversationList",
	"ModelMenu",
	"MontiLauncher",
	"Trace",
];

function Sheet() {
	return (
		<SheetPage title="AI" note="AI의 모든 스토리. 떠 있는 판은 열린 채로.">
			<StorySheet modules={ALL_STORY_MODULES} modes={SHEET_MODES} prefix="AI/" order={ORDER} />
		</SheetPage>
	);
}

export const Light: StoryObj = { name: "밝게", render: Sheet, globals: { theme: "light" } };
export const Dark: StoryObj = { name: "어둡게", render: Sheet, globals: { theme: "dark" } };
