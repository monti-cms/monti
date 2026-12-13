import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Button, Field, Icon, Input, Textarea, ThinkingIndicator } from "../foundation.ts";
import { FloatingPanel } from "./floating-panel.tsx";

const meta = {
	title: "Patterns/FloatingPanel",
	component: FloatingPanel,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-140 justify-end bg-surface-0 p-3">
				<Story />
			</div>
		),
	],
	args: {
		title: "속성",
		onClose: fn(),
		children: (
			<div className="flex flex-col gap-4">
				<Field label="주소">
					<Input defaultValue="api-key" />
				</Field>
				<Field label="요약">
					<Textarea rows={3} defaultValue="관리 화면에서 API 키를 넣는 길을 안내한다." />
				</Field>
			</div>
		),
	},
} satisfies Meta<typeof FloatingPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "속성 패널",
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("region", { name: "속성" })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "닫기" }));
		await expect(args.onClose).toHaveBeenCalledOnce();
	},
};

export const Chat: Story = {
	name: "AI 대화 패널",
	args: {
		title: "Monti",
		width: "lg",
		headerActions: (
			<Button variant="quiet" size="sm" iconOnly aria-label="더보기">
				<Icon icon={Ellipsis} />
			</Button>
		),
		children: (
			<div className="flex flex-col gap-3 text-type-body">
				<p className="m-0 self-end rounded-xl bg-primary-soft px-3 py-2 ring-1 ring-primary-soft-line ring-inset">
					요약을 두 문장으로 줄여 줘.
				</p>
				<ThinkingIndicator label="생각하는 중" />
			</div>
		),
		footer: <Textarea rows={2} placeholder="Monti에게 묻기" />,
	},
};

export const Narrow: Story = { name: "좁은 너비", args: { width: "sm" } };
