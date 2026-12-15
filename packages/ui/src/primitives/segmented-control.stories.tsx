import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutGrid, List } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Icon } from "./icon.tsx";
import { SegmentedControl } from "./segmented-control.tsx";

const meta = {
	title: "Components/Actions/SegmentedControl",
	component: SegmentedControl,
	args: {
		"aria-label": "테마",
		defaultValue: "system",
		options: [
			{ value: "system", label: "시스템" },
			{ value: "light", label: "밝게" },
			{ value: "dark", label: "어둡게" },
		],
		onValueChange: fn(),
	},
} satisfies Meta<typeof SegmentedControl>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("radio", { name: "어둡게" }));
		await expect(args.onValueChange).toHaveBeenCalledWith("dark");
	},
};

export const Disabled: Story = { name: "꺼짐", args: { disabled: true } };

export const IconOnly: Story = {
	name: "아이콘만",
	args: {
		"aria-label": "보기",
		defaultValue: "list",
		iconOnly: true,
		options: [
			{ value: "list", label: <Icon icon={List} />, ariaLabel: "목록" },
			{ value: "grid", label: <Icon icon={LayoutGrid} />, ariaLabel: "격자" },
		],
	},
};
