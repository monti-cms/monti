import type { Meta, StoryObj } from "@storybook/react-vite";
import { History, Image } from "lucide-react";
import { expect, fn } from "storybook/test";
import { DemoConversation } from "../stories/demo.tsx";
import { ChatAttachment, ChatItem, ChatMarker, ChatMessage, ChatQueued, ChatThread } from "./chat-thread.tsx";

const meta = {
	title: "Patterns/ChatThread",
	tags: ["autodocs"],
	component: ChatMessage,
	subcomponents: { ChatThread, ChatItem, ChatMarker, ChatAttachment, ChatQueued },
	args: {
		from: "user",
		children: "요약을 두 문장으로 줄여 줘.",
	},
	argTypes: {
		from: { control: "inline-radio", options: ["user", "assistant"] },
	},
	decorators: [
		(Story) => (
			<div className="w-96 bg-frame p-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ChatMessage>;
export default meta;

type Story = StoryObj<typeof meta>;

export const User: Story = { name: "사람의 글" };

export const Assistant: Story = {
	name: "AI의 답",
	args: {
		from: "assistant",
		children: "요약을 «관리 화면에서 API 키를 넣는 길을 안내한다. 키는 한 번만 보인다.»로 줄였어요.",
	},
};

/** 대화 칸 위쪽에 쌓여 있는 지난 문답. */
const OLD_MESSAGES = [
	{ id: "old-1", from: "user", text: "1번째 질문이에요." },
	{ id: "old-2", from: "assistant", text: "알겠어요. 글을 읽고 정리해 둘게요." },
	{ id: "old-3", from: "user", text: "2번째 질문이에요." },
	{ id: "old-4", from: "assistant", text: "알겠어요. 글을 읽고 정리해 둘게요." },
] as const;

export const Thread: Story = {
	name: "대화 칸",
	decorators: [
		(Story) => (
			<div className="flex h-120 w-96 flex-col overflow-hidden rounded-block bg-frame">
				<Story />
			</div>
		),
	],
	render: () => (
		<ChatThread>
			<ChatItem messageId="day">
				<ChatMarker variant="separator">오늘</ChatMarker>
			</ChatItem>
			{OLD_MESSAGES.map((message) => (
				<ChatItem key={message.id} messageId={message.id} scrollAnchor={message.from === "user"}>
					<ChatMessage from={message.from}>{message.text}</ChatMessage>
				</ChatItem>
			))}
			<DemoConversation />
		</ChatThread>
	),
};

export const Markers: Story = {
	name: "알림 줄",
	render: () => (
		<div className="flex flex-col gap-4">
			<ChatMarker variant="separator">오늘</ChatMarker>
			<ChatMarker icon={<History />}>새 대화를 시작했어요</ChatMarker>
			<ChatMarker variant="border">이전 대화 3개</ChatMarker>
		</div>
	),
};

export const Attachments: Story = {
	name: "붙인 파일",
	render: () => (
		<div className="flex flex-col gap-2">
			<ChatAttachment title="api-key-guide.pdf" description="PDF · 2.4MB" onRemove={fn()} />
			<ChatAttachment title="cover.png" description="올리는 중" state="uploading" icon={<Image />} />
			<ChatAttachment title="notes.md" description="읽는 중" state="processing" />
			<ChatAttachment title="draft.docx" description="10MB를 넘어요" state="error" onRemove={fn()} />
			<ChatAttachment title="outline.txt" description="보내면 올라가요" state="idle" />
		</div>
	),
};

const onCancel = fn();

export const Queued: Story = {
	name: "일하는 중에 보낸 글",
	render: () => <ChatQueued onCancel={onCancel}>말투는 그대로 둬.</ChatQueued>,
	play: async ({ canvas, userEvent }) => {
		onCancel.mockClear();
		await expect(canvas.getByText("대기 중")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "보내지 않기" }));
		await expect(onCancel).toHaveBeenCalledOnce();
	},
};
