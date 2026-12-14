import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpRight, BookOpen, Brain, Globe, PencilLine, Search } from "lucide-react";
import { expect } from "storybook/test";
import { CodeBlock, CodeBlockContent } from "./code-block.tsx";
import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "./trace.tsx";

const meta = {
	title: "Patterns/Trace",
	tags: ["autodocs"],
	component: TraceLine,
	subcomponents: {
		Trace,
		TraceIcon,
		TraceTitle,
		TraceCollapsible,
		TraceCollapsibleTrigger,
		TraceCollapsibleContent,
	},
	args: { status: undefined, children: null },
	argTypes: {
		status: { control: "select", options: [undefined, "running", "error"] },
		children: { control: false },
	},
	render: (args) => (
		<Trace>
			<TraceLine status={args.status}>
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>
					{args.status === "running"
						? "요약을 고치고 있어요"
						: args.status === "error"
							? "요약을 고치지 못했어요"
							: "요약을 고쳤어요"}
				</TraceTitle>
			</TraceLine>
		</Trace>
	),
} satisfies Meta<typeof TraceLine>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "끝난 일" };
export const Running: Story = { name: "하는 중", args: { status: "running" } };
export const Failed: Story = { name: "실패", args: { status: "error" } };

function DoneLines() {
	return (
		<>
			<TraceLine>
				<TraceIcon>
					<BookOpen />
				</TraceIcon>
				<TraceTitle>글 'API 키 바꾸기'를 읽었어요</TraceTitle>
			</TraceLine>
			<TraceLine>
				<TraceIcon>
					<Search />
				</TraceIcon>
				<TraceTitle>비슷한 요약 3편을 찾았어요</TraceTitle>
			</TraceLine>
		</>
	);
}

export const Working: Story = {
	name: "일하는 동안",
	render: () => (
		<Trace>
			<DoneLines />
			<TraceLine status="running">
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>요약을 고치고 있어요</TraceTitle>
			</TraceLine>
		</Trace>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent("요약을 고치고 있어요");
	},
};

export const Folded: Story = {
	name: "답이 온 뒤 접힘",
	render: () => (
		<Trace summary="한 일 3가지 · 4초">
			<DoneLines />
			<TraceLine>
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>요약을 고쳤어요</TraceTitle>
			</TraceLine>
		</Trace>
	),
	play: async ({ canvas, userEvent }) => {
		const summary = canvas.getByRole("button", { name: /한 일 3가지/ });
		await expect(summary).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(summary);
		await expect(summary).toHaveAttribute("aria-expanded", "true");
		await expect(canvas.getByText("요약을 고쳤어요")).toBeVisible();
	},
};

export const Expandable: Story = {
	name: "펼치는 줄",
	render: () => (
		<Trace>
			<TraceCollapsible>
				<TraceCollapsibleTrigger>
					<TraceLine>
						<TraceIcon>
							<Brain />
						</TraceIcon>
						<TraceTitle>어떻게 줄일지 생각했어요</TraceTitle>
					</TraceLine>
				</TraceCollapsibleTrigger>
				<TraceCollapsibleContent>
					요약이 세 문장이라 첫 문장의 설명을 둘째 문장에 합치면 두 문장이 된다.
				</TraceCollapsibleContent>
			</TraceCollapsible>
			<TraceCollapsible defaultOpen>
				<TraceCollapsibleTrigger>
					<TraceLine>
						<TraceIcon>
							<BookOpen />
						</TraceIcon>
						<TraceTitle>글 3편을 읽었어요</TraceTitle>
					</TraceLine>
				</TraceCollapsibleTrigger>
				<TraceCollapsibleContent>
					<CodeBlock size="sm">
						<CodeBlockContent wrap maxHeight="sm">
							{"entries_get post-11\nentries_get post-14\nentries_get post-15"}
						</CodeBlockContent>
					</CodeBlock>
				</TraceCollapsibleContent>
			</TraceCollapsible>
		</Trace>
	),
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: /생각했어요/ });
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(trigger);
		await expect(trigger).toHaveAttribute("aria-expanded", "true");
	},
};

export const FailedDetail: Story = {
	name: "실패를 펼침",
	render: () => (
		<Trace>
			<DoneLines />
			<TraceCollapsible defaultOpen>
				<TraceCollapsibleTrigger>
					<TraceLine status="error">
						<TraceIcon>
							<PencilLine />
						</TraceIcon>
						<TraceTitle>요약을 고치지 못했어요</TraceTitle>
					</TraceLine>
				</TraceCollapsibleTrigger>
				<TraceCollapsibleContent>
					<CodeBlock size="sm" tone="error">
						<CodeBlockContent wrap maxHeight="sm">
							{"entries_update post-11\n→ CONFLICT: 다른 곳에서 먼저 고친 글이에요 (version 7 ≠ 6)"}
						</CodeBlockContent>
					</CodeBlock>
				</TraceCollapsibleContent>
			</TraceCollapsible>
		</Trace>
	),
};

export const Sources: Story = {
	name: "출처 묶음",
	render: () => (
		<Trace>
			<TraceCollapsible defaultOpen>
				<TraceCollapsibleTrigger>
					<TraceLine>
						<TraceIcon>
							<Globe />
						</TraceIcon>
						<TraceTitle>출처 2곳을 참고했어요</TraceTitle>
					</TraceLine>
				</TraceCollapsibleTrigger>
				<TraceCollapsibleContent>
					<Trace>
						{["MDN · KeyboardEvent", "AI SDK · toolApproval"].map((title) => (
							<a key={title} href="https://example.com" target="_blank" rel="noreferrer">
								<TraceLine>
									<TraceIcon>
										<Globe />
									</TraceIcon>
									<TraceTitle>
										{title}
										<span className="sr-only"> (새 탭에서 열림)</span>
									</TraceTitle>
									<TraceIcon>
										<ArrowUpRight />
									</TraceIcon>
								</TraceLine>
							</a>
						))}
					</Trace>
				</TraceCollapsibleContent>
			</TraceCollapsible>
		</Trace>
	),
};
