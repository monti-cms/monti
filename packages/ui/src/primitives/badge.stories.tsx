import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Badge, CountBadge, FieldAffix } from "./badge.tsx";

const meta = {
	title: "Components/Display/Badge",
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

/** 목록의 제목 옆 짧은 상태 말. */
export const Label: Story = {
	name: "말 배지 · 보통과 주의",
	render: () => (
		<div className="flex items-center gap-3">
			<Badge>기본</Badge>
			<Badge tone="warning">원문 바뀜</Badge>
		</div>
	),
	play: async ({ canvas }) => {
		const warning = canvas.getByText("원문 바뀜");
		await expect(warning).toHaveAttribute("data-tone", "warning");
		await expect(getComputedStyle(warning).color).not.toBe(getComputedStyle(canvas.getByText("기본")).color);
	},
};
