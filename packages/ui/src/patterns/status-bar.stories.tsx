import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Pager, StatusBar } from "./status-bar.tsx";

const pagerArgs = {
	page: 1,
	totalPages: 6,
	previousLabel: "이전 쪽",
	nextLabel: "다음 쪽",
	onPageChange: fn(),
	pageSize: 25,
	pageSizes: [25, 50, 100],
	pageSizeLabel: "한 쪽에 보일 수",
	formatPageSize: (size: number) => `${size}개씩`,
	onPageSizeChange: fn(),
};

const meta = {
	title: "Components/Layout/StatusBar",
	component: StatusBar,
	args: { start: <Pager {...pagerArgs} /> },
} satisfies Meta<typeof StatusBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 40px 줄과 32px 쪽 이동",
	play: async ({ canvas, canvasElement }) => {
		const bar = canvasElement.querySelector('[data-slot="status-bar"]') as HTMLElement;
		await expect(bar.offsetHeight).toBe(40);
		await expect(canvas.getByRole("button", { name: "다음 쪽" }).offsetHeight).toBe(32);
	},
};

export const SmallPager: Story = {
	name: "작은 쪽 이동 · 막대 안 28px",
	render: () => <Pager {...pagerArgs} size="sm" />,
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "다음 쪽" }).offsetHeight).toBe(28);
		await expect(canvas.getByRole("button", { name: "한 쪽에 보일 수 25개씩" }).offsetHeight).toBe(28);
	},
};
