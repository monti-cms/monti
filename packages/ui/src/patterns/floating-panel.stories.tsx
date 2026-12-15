import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Field, Input, Textarea } from "../foundation.ts";
import { FloatingPanel } from "./floating-panel.tsx";

const meta = {
	title: "Components/Layout/FloatingPanel",
	component: FloatingPanel,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-140 justify-end bg-frame p-3">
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

export const Narrow: Story = { name: "좁은 너비", args: { width: "sm" } };
