import type { Meta, StoryObj } from "@storybook/react-vite";
import { Lock } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";
import { Badge, CountBadge, FieldAffix } from "./badge.tsx";
import { Icon } from "./icon.tsx";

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

/** 왜 붙었는지는 말풍선이 알린다. 키보드로도 열린다. */
export const WithHint: Story = {
	name: "말 배지 · 아이콘과 이유 말풍선",
	render: () => (
		<Badge icon={<Icon icon={Lock} size="sm" />} hint="개발 서버에서만 수정할 수 있어요">
			읽기 전용
		</Badge>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.tab();
		await expect(canvas.getByText("읽기 전용")).toHaveFocus();
		const hint = await screen.findByText("개발 서버에서만 수정할 수 있어요");
		await waitFor(() => expect(hint).toBeVisible());
	},
};
