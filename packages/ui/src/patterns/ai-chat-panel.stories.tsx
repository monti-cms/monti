import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { DemoConversation } from "../stories/demo.tsx";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { ChatInput } from "./chat-input.tsx";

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
