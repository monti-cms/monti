import type { Meta, StoryObj } from "@storybook/react-vite";
import { History, Image } from "lucide-react";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { Button, ThinkingIndicator } from "../foundation.ts";
import { SurfaceProvider } from "../lib/surface.tsx";
import { DemoConversation } from "../stories/demo.tsx";
import { ChatInput } from "./chat-input.tsx";
import { ChatAttachment, ChatItem, ChatMarker, ChatMessage, ChatQueued, ChatThread } from "./chat-thread.tsx";

const meta = {
	title: "AI/ChatThread",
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
		<ChatThread anchorId="m1">
			<ChatItem messageId="day">
				<ChatMarker variant="separator">오늘</ChatMarker>
			</ChatItem>
			{OLD_MESSAGES.map((message) => (
				<ChatItem key={message.id} messageId={message.id}>
					<ChatMessage from={message.from}>{message.text}</ChatMessage>
				</ChatItem>
			))}
			<DemoConversation />
		</ChatThread>
	),
};

/** 넓은 화면의 대화: 글이 가운데 한 단에 서고, 아래 보내기 칸(620px 단)과 양 끝이 같다. */
export const Column: Story = {
	name: "가운데 한 단",
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<SurfaceProvider value="block">
				<div data-monti-surface="block" className="flex h-120 w-225 flex-col bg-block">
					<Story />
				</div>
			</SurfaceProvider>
		),
	],
	render: () => (
		<>
			<div className="min-h-0 flex-1">
				<ChatThread column anchorId="m1">
					<DemoConversation />
				</ChatThread>
			</div>
			<div className="mx-auto w-full max-w-155">
				<ChatInput onSubmit={fn()} />
			</div>
		</>
	),
	play: async ({ canvasElement }) => {
		const box = (slot: string) => canvasElement.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();
		await expect(box("message")?.left).toBe(box("input-group")?.left);
		await expect(box("message")?.right).toBe(box("input-group")?.right);
	},
};

type Line = { id: string; from: "user" | "assistant" | "thinking"; text: string };

const ANSWER = "알겠어요. 글을 읽고 정리해 둘게요. 고친 곳은 글 설정에 제안으로 남겨 둘게요.";
const PAIRS: Line[] = [1, 2, 3, 4].flatMap((n) => [
	{ id: `q${n}`, from: "user" as const, text: `${n}번째 질문이에요.` },
	{ id: `a${n}`, from: "assistant" as const, text: ANSWER },
]);

/** 보내기는 질문과 생각하는 줄을 더하고, 답 오기는 한 번에 생각하는 줄을 답으로 바꾼다(줄 수가 같다). */
function AnchorDemo() {
	const [lines, setLines] = useState<Line[]>(PAIRS);
	const send = () =>
		setLines((prev) => [
			...prev,
			{ id: "q5", from: "user", text: "5번째 질문이에요." },
			{ id: "thinking", from: "thinking", text: "" },
		]);
	const answer = () =>
		setLines((prev) =>
			prev.map((line) => (line.from === "thinking" ? { id: "a5", from: "assistant", text: "줄였어요." } : line)),
		);
	return (
		<div className="flex h-120 w-96 flex-col overflow-hidden rounded-block bg-frame">
			<div className="flex gap-2 p-2">
				<Button size="sm" onClick={send}>
					보내기
				</Button>
				<Button size="sm" onClick={answer}>
					답 오기
				</Button>
			</div>
			<div className="min-h-0 flex-1">
				<ChatThread anchorId={lines.findLast((line) => line.from === "user")?.id}>
					{lines.map((line) => (
						<ChatItem key={line.id} messageId={line.id}>
							{line.from === "thinking" ? (
								<ThinkingIndicator label="생각하는 중…" />
							) : (
								<ChatMessage from={line.from}>{line.text}</ChatMessage>
							)}
						</ChatItem>
					))}
				</ChatThread>
			</div>
		</div>
	);
}

/** 스크롤이 멈출 때까지(두 프레임 연달아 `scrollTop`이 같을 때까지) 기다린다. */
async function scrollSettled(viewport: HTMLElement) {
	const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
	let last = -1;
	for (let i = 0; i < 120; i += 1) {
		await frame();
		await frame();
		if (viewport.scrollTop === last) return;
		last = viewport.scrollTop;
	}
	throw new Error("스크롤이 멈추지 않았다");
}

export const AnchorStays: Story = {
	name: "답이 와도 지금 질문에 머문다",
	render: () => <AnchorDemo />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		const viewport = canvasElement.querySelector<HTMLElement>('[data-slot="message-scroller-viewport"]') as HTMLElement;
		await waitFor(() => expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight));
		await userEvent.click(canvas.getByRole("button", { name: "보내기" }));
		await canvas.findByText("5번째 질문이에요.");
		await scrollSettled(viewport);
		await userEvent.click(canvas.getByRole("button", { name: "답 오기" }));
		await canvas.findByText("줄였어요.");
		await scrollSettled(viewport);
		const box = viewport.getBoundingClientRect();
		const first = canvas.getByText("1번째 질문이에요.").getBoundingClientRect();
		const last = canvas.getByText("5번째 질문이에요.").getBoundingClientRect();
		// 첫 질문은 칸 위로 벗어나 있고, 지금 질문은 칸 안에 있다.
		await expect(first.bottom).toBeLessThan(box.top);
		await expect(last.top).toBeGreaterThanOrEqual(box.top);
		await expect(last.bottom).toBeLessThanOrEqual(box.bottom);
	},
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
