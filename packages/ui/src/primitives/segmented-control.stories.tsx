import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { SegmentedControl } from "./segmented-control.tsx";

const meta = {
	title: "Primitives/SegmentedControl",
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
