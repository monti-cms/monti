import type { Meta, StoryObj } from "@storybook/react-vite";
import { Code2, Link2 } from "lucide-react";
import { expect, fn } from "storybook/test";
import { ModeBar } from "./mode-bar.tsx";

const meta = {
	title: "Components/Actions/ModeBar",
	component: ModeBar,
	args: { icon: Link2, shortcut: "Esc", onCancel: fn(), children: "연결할 번역 블록을 클릭하세요" },
} satisfies Meta<typeof ModeBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent("연결할 번역 블록을 클릭하세요");
		const bar = canvasElement.querySelector('[data-slot="mode-bar"]') as HTMLElement;
		await expect(bar.getBoundingClientRect().height).toBe(44);
		await userEvent.click(canvas.getByRole("button", { name: "취소 Esc" }));
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

export const Plain: Story = {
	name: "아이콘 · 단축키 없음",
	args: { icon: undefined, shortcut: undefined },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "취소" })).toBeVisible();
	},
};

/** 확정하는 단추를 눌러도 본문에서 고른 글자는 그대로다. */
export const Action: Story = {
	name: "확정하는 단추",
	args: {
		icon: Code2,
		children: "연결할 본문 글자를 선택하세요",
		action: { label: "연결", shortcut: "Enter", onClick: fn() },
	},
	decorators: [
		(Story) => (
			<div className="flex flex-col items-start gap-4">
				<p className="m-0">본문의 글자</p>
				<Story />
			</div>
		),
	],
	play: async ({ args, canvas, userEvent }) => {
		window.getSelection()?.selectAllChildren(canvas.getByText("본문의 글자"));
		await userEvent.click(canvas.getByRole("button", { name: "연결 Enter" }));
		await expect(args.action?.onClick).toHaveBeenCalledOnce();
		await expect(args.onCancel).not.toHaveBeenCalled();
		await expect(window.getSelection()?.toString()).toBe("본문의 글자");
		await userEvent.click(canvas.getByRole("button", { name: "취소 Esc" }));
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

/** 좁은 자리에서는 글만 말줄임되고 `취소`는 그대로 선다. */
export const Narrow: Story = {
	name: "좁은 자리 (240px)",
	decorators: [
		(Story) => (
			<div className="flex w-60">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		const bar = canvasElement.querySelector('[data-slot="mode-bar"]') as HTMLElement;
		await expect(bar.getBoundingClientRect().width).toBeLessThanOrEqual(240);
		await expect(canvas.getByRole("button", { name: "취소 Esc" })).toBeVisible();
	},
};
