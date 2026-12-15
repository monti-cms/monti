import type { Meta, StoryObj } from "@storybook/react-vite";
import { Kbd } from "./kbd.tsx";

const meta = {
	title: "Components/Display/Kbd",
	component: Kbd,
	args: { children: "K" },
} satisfies Meta<typeof Kbd>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Shortcut: Story = {
	name: "단축키",
	render: () => (
		<span className="inline-flex gap-1">
			<Kbd>⌘</Kbd>
			<Kbd>K</Kbd>
		</span>
	),
};
