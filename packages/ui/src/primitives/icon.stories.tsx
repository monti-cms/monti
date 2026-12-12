import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { Icon } from "./icon.tsx";

const meta = {
	title: "Primitives/Icon",
	component: Icon,
	args: { icon: Plus, size: "md" },
	argTypes: { icon: { control: false } },
} satisfies Meta<typeof Icon>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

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
