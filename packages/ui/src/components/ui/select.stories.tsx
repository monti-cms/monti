import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen } from "storybook/test";
import { Select } from "./select.tsx";

const meta = {
	title: "Components/Select",
	component: Select,
	args: {
		"aria-label": "주소에 언어 표시",
		defaultValue: "translated",
		options: [
			{ value: "translated", label: "번역만" },
			{ value: "always", label: "항상" },
		],
		onValueChange: fn(),
	},
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Select>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox", { name: "주소에 언어 표시" }));
		await userEvent.click(await screen.findByRole("option", { name: "항상" }));
		await expect(args.onValueChange).toHaveBeenCalledWith("always");
	},
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Select {...args} defaultValue={null} placeholder="고르기" />
			<Select {...args} ai />
			<Select {...args} invalid />
			<Select {...args} disabled />
		</div>
	),
};
