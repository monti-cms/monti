import type { Meta, StoryObj } from "@storybook/react-vite";
import { SquarePen } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Button, Icon } from "../foundation.ts";
import { DemoConversation } from "../stories/demo.tsx";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { ChatInput } from "./chat-input.tsx";

const meta = {
	title: "Patterns/AIChatPanel",
	tags: ["autodocs"],
	component: AiChatPanel,
	parameters: { layout: "fullscreen" },
	args: {
		title: "새 대화",
		onClose: fn(),
		empty: false,
		thinking: false,
		thinkingLabel: "생각하는 중",
		emptyTitle: "무엇을 도와드릴까요?",
		emptyDescription: "지금 열린 글을 읽고 고치거나, 새 글의 초안을 써요.",
		headerActions: (
			<Button variant="quiet" size="sm" iconOnly aria-label="새 대화">
				<Icon icon={SquarePen} />
			</Button>
		),
		footer: <ChatInput onSubmit={fn()} />,
	},
	argTypes: {
		headerActions: { control: false },
		footer: { control: false },
		children: { control: false },
		suggestions: { control: false },
	},
	decorators: [
		(Story) => (
			<div className="flex h-160 justify-end bg-surface-0 p-3">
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
		],
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "어울리는 태그 찾기" }));
		await expect(args.suggestions?.[1]?.onSelect).toHaveBeenCalledOnce();
	},
};

export const Conversation: Story = {
	name: "대화 중",
	args: { title: "요약 두 문장으로 줄이기", thinking: true, children: <DemoConversation /> },
	play: async ({ canvas }) => {
		const heading = canvas.getByRole("heading", { level: 2 });
		await expect(heading).toHaveTextContent("요약 두 문장으로 줄이기");
		await expect(heading.querySelector("svg, img")).toBeNull();
	},
};
