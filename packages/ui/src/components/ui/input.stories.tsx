import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Input } from "./input.tsx";

const meta = {
	title: "Components/Forms/Input",
	component: Input,
	args: { "aria-label": "사이트 이름", placeholder: "글 찾기", size: "md" },
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Input>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "사이트 이름" });
		await userEvent.type(input, "Monti");
		await expect(input).toHaveValue("Monti");
	},
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Input {...args} size="sm" defaultValue="sm 28px" />
			<Input {...args} size="md" defaultValue="md 32px" />
		</div>
	),
};

export const Inline: Story = {
	name: "줄 안의 칸",
	args: { variant: "inline", "aria-label": "언어", placeholder: "언어", defaultValue: "ts" },
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Input {...args} aria-invalid defaultValue="post-" />
			<Input {...args} disabled defaultValue="꺼진 칸" />
		</div>
	),
};
