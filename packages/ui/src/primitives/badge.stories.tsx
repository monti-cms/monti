import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CountBadge, FieldAffix } from "./badge.tsx";

const meta = {
	title: "Components/Display/CountBadge",
	component: CountBadge,
	args: { children: 3 },
} satisfies Meta<typeof CountBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Tones: Story = {
	name: "개수 알약 · 보통과 주색",
	render: () => (
		<div className="flex items-center gap-3">
			<CountBadge>3</CountBadge>
			<CountBadge tone="primary">12</CountBadge>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByText("12")).toHaveAttribute("data-tone", "primary");
	},
};

export const Affix: Story = {
	name: "입력칸 옆 고정 글자",
	render: () => <FieldAffix>.png</FieldAffix>,
	play: async ({ canvas }) => {
		await expect(canvas.getByText(".png").offsetHeight).toBe(32);
	},
};
