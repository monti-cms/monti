import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Chip } from "./chip.tsx";

const meta = {
	title: "Primitives/Chip",
	component: Chip,
	args: { children: "블로그" },
} satisfies Meta<typeof Chip>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Removable: Story = {
	name: "지우기",
	args: { children: "기술", onRemove: fn() },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "지우기" }));
		await expect(args.onRemove).toHaveBeenCalledOnce();
	},
};

export const Ai: Story = { name: "AI가 채움", args: { children: "CMS", ai: true } };

export const WithIcon: Story = {
	name: "아이콘",
	args: { children: "API 키 바꾸기", icon: FileText, onRemove: fn(), removeLabel: "빼기" },
};
