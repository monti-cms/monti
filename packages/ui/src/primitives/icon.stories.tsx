import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { expect } from "storybook/test";
import { Icon } from "./icon.tsx";

const meta = {
	title: "Foundations/Icon",
	component: Icon,
	args: { icon: Plus, size: "md" },
	argTypes: { icon: { control: false } },
} satisfies Meta<typeof Icon>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

/** 옆 글자보다 흐린 아이콘. */
export const Soft: Story = {
	name: "흐리게",
	render: (args) => (
		<div className="flex items-center gap-4 text-ink">
			<Icon {...args} />
			<Icon {...args} soft />
		</div>
	),
	play: async ({ canvasElement }) => {
		const [plain, soft] = canvasElement.querySelectorAll('[data-slot="icon"]');
		await expect(getComputedStyle(soft).color).not.toBe(getComputedStyle(plain).color);
		await expect(soft).toHaveStyle({ flexShrink: "0" });
	},
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex items-center gap-4 text-ink">
			<Icon {...args} size="sm" />
			<Icon {...args} size="md" />
			<Icon {...args} size="lg" />
		</div>
	),
};
