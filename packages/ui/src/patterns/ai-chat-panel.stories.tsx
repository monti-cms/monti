import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { DemoConversation } from "../stories/demo.tsx";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { ChatInput } from "./chat-input.tsx";
import { ChatItem, ChatMessage } from "./chat-thread.tsx";
import { ConversationList, ConversationListItem } from "./conversation-list.tsx";
import { ToolApprovalCard } from "./tool-approval-card.tsx";
import { Trace, TraceLine, TraceTitle } from "./trace.tsx";

const meta = {
	title: "AI/AIChatPanel",
	tags: ["autodocs"],
	component: AiChatPanel,
	parameters: { layout: "fullscreen" },
	args: {
		title: "새 대화",
		onClose: fn(),
		empty: false,
		thinking: false,
		onHistory: fn(),
		onNewChat: fn(),
		onExpand: fn(),
		emptyTitle: "무엇을 도와드릴까요?",
		emptyDescription: "지금 열린 글을 읽고 고치거나, 새 글의 초안을 써요.",
		footer: <ChatInput onSubmit={fn()} />,
	},
	argTypes: {
		footer: { control: false },
		children: { control: false },
		suggestions: { control: false },
		view: { control: false },
	},
	decorators: [
		(Story) => (
			<div className="flex h-160 justify-end bg-frame p-3">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof AiChatPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
	name: "빈 대화",
	args: {
		empty: true,
		suggestions: [
			{ label: "요약을 두 문장으로", onSelect: fn() },
			{ label: "어울리는 태그 찾기", onSelect: fn() },
			{ label: "영어로 옮기기", onSelect: fn() },
			{ label: "이 글의 도입부를 더 짧고 읽기 쉽게 다듬고 요약도 함께 써 줘", onSelect: fn() },
		],
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "어울리는 태그 찾기" }));
		await expect(args.suggestions?.[1]?.onSelect).toHaveBeenCalledOnce();
		// 긴 추천 문구는 창 밖으로 넘치지 않고 끝을 줄인다.
		const body = canvas.getByRole("list", { name: "이렇게 물어보세요" }).parentElement;
		if (!body) throw new Error("추천 목록을 감싼 칸이 있어야 한다");
		const box = body.getBoundingClientRect();
		const pad = Number.parseFloat(getComputedStyle(body).paddingInline);
		const long = canvas.getByRole("button", { name: /도입부/ }).getBoundingClientRect();
		await expect(long.left).toBeGreaterThanOrEqual(box.left + pad);
		await expect(long.right).toBeLessThanOrEqual(box.right - pad);
	},
};

export const Conversation: Story = {
	name: "대화 중",
	args: { title: "요약 두 문장으로 줄이기", thinking: true, anchorId: "m1", children: <DemoConversation /> },
	play: async ({ canvas }) => {
		const heading = canvas.getByRole("heading", { level: 2 });
		await expect(heading).toHaveTextContent("요약 두 문장으로 줄이기");
		await expect(heading.querySelector("svg, img")).toBeNull();
		const names = canvas.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
		await expect(names.slice(0, 4)).toEqual(["지난 대화", "새 대화", "크게 보기", "닫기"]);
	},
};

export const OneLine: Story = {
	name: "글 · 한 일 · 승인 상자 · 생각 칩 · 보내기 칸이 같은 12px 세로줄에 선다",
	args: {
		title: "휴지통 정리",
		thinking: true,
		children: (
			<ChatItem messageId="m1">
				<ChatMessage
					from="assistant"
					before={
						<Trace>
							<TraceLine>
								<TraceTitle>글 목록을 봤어요</TraceTitle>
							</TraceLine>
						</Trace>
					}
					after={<ToolApprovalCard title="휴지통으로 보낼까요?" target="임시 메모" />}
				>
					오래된 메모 하나를 찾았어요.
				</ChatMessage>
			</ChatItem>
		),
	},
	play: async ({ canvasElement }) => {
		const left = (selector: string) => {
			const element = canvasElement.querySelector(selector);
			if (!element) throw new Error(`${selector}가 없다`);
			return element.getBoundingClientRect().left;
		};
		const panel = left('[data-slot="floating-panel"]');
		const lines = {
			trace: left('[data-slot="trace"]') - panel,
			text: left('[data-slot="bubble"]') - panel,
			card: left('[data-slot="tool-approval"]') - panel,
			thinking: left('[data-slot="thinking-indicator"]') - panel,
			input: left('[data-slot="input-group"]') - panel,
		};
		await expect(lines).toEqual({ trace: 12, text: 12, card: 12, thinking: 12, input: 12 });
	},
};

export const PastConversations: Story = {
	name: "지난 대화",
	args: {
		title: "지난 대화",
		historyOpen: true,
		footer: undefined,
		view: (
			<ConversationList label="지난 대화">
				<ConversationListItem title="요약 두 문장으로 줄이기" time="방금" selected onSelect={fn()} />
				<ConversationListItem title="휴지통 정리" time="어제" onSelect={fn()} />
			</ConversationList>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "지난 대화" })).toHaveAttribute("aria-pressed", "true");
		// 줄의 글자가 창 제목과 같은 세로줄에서 시작한다.
		const title = canvas.getByRole("heading", { level: 2 }).getBoundingClientRect().left;
		await expect(canvas.getByText("휴지통 정리").getBoundingClientRect().left).toBe(title);
	},
};
