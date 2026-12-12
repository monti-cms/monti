import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpRight, BookOpen, Brain, Globe, PencilLine } from "lucide-react";
import { expect } from "storybook/test";
import { CodeBlock, CodeBlockContent } from "./code-block.tsx";
import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceDescription,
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
		TraceDescription,
		TraceCollapsible,
		TraceCollapsibleTrigger,
		TraceCollapsibleContent,
	},
	args: { status: undefined, children: null },
	argTypes: {
		status: { control: "select", options: [undefined, "running", "error", "pending"] },
		children: { control: false },
	},
	render: (args) => (
		<Trace>
			<TraceLine status={args.status}>
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>
					{args.status === "running" ? "요약 고치는 중" : args.status === "error" ? "요약 고치지 못함" : "요약 고침"}
				</TraceTitle>
				<TraceDescription>2줄</TraceDescription>
			</TraceLine>
		</Trace>
	),
} satisfies Meta<typeof TraceLine>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "끝난 일" };
export const Running: Story = { name: "하는 중", args: { status: "running" } };
export const Failed: Story = { name: "실패", args: { status: "error" } };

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
						<TraceTitle>생각함</TraceTitle>
						<TraceDescription>4초</TraceDescription>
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
						<TraceTitle>글 3편 읽음</TraceTitle>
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
		const trigger = canvas.getByRole("button", { name: /생각함/ });
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(trigger);
		await expect(trigger).toHaveAttribute("aria-expanded", "true");
	},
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
						<TraceTitle>출처 2곳 참고</TraceTitle>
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

export const Plan: Story = {
	name: "계획(아직 시작하지 않은 단계)",
	render: () => (
		<Trace>
			<TraceLine>
				<TraceIcon>
					<BookOpen />
				</TraceIcon>
				<TraceTitle>글 읽기</TraceTitle>
			</TraceLine>
			<TraceLine status="running">
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>요약 고치는 중</TraceTitle>
			</TraceLine>
			<TraceLine status="pending">
				<TraceIcon>
					<PencilLine />
				</TraceIcon>
				<TraceTitle>태그 더하기</TraceTitle>
			</TraceLine>
		</Trace>
	),
};
