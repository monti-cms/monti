import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Branch, Divider } from "./divider.tsx";

const meta = {
	title: "Components/Layout/Divider",
	component: Divider,
} satisfies Meta<typeof Divider>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
	name: "가로 · 구역 사이",
	render: () => (
		<div className="flex w-60 flex-col gap-3 text-type-menu">
			<span>정렬</span>
			<Divider />
			<span>필터</span>
		</div>
	),
	play: async ({ canvasElement }) => {
		const line = canvasElement.querySelector<HTMLElement>('[data-slot="divider"]');
		await expect([line?.offsetWidth, line?.offsetHeight]).toEqual([240, 1]);
	},
};

export const Vertical: Story = {
	name: "세로 · 막대 안 단추 묶음 사이",
	render: () => (
		<div className="flex h-8 items-center text-type-menu">
			<span>옮기기</span>
			<Divider orientation="vertical" />
			<span>휴지통으로</span>
		</div>
	),
	play: async ({ canvasElement }) => {
		const line = canvasElement.querySelector<HTMLElement>('[data-slot="divider"]');
		await expect([line?.offsetWidth, line?.offsetHeight]).toEqual([1, 18]);
		const middle = (element: Element | null | undefined) => {
			const { top = 0, height = 0 } = element?.getBoundingClientRect() ?? {};
			return top + height / 2;
		};
		await expect(middle(line)).toBe(middle(line?.parentElement));
	},
};

export const Branches: Story = {
	name: "분기선 · 하위 필드와 폴더 트리",
	render: () => (
		<div className="flex w-72 flex-col gap-4 text-type-menu">
			<Branch>
				<span>고른 선택지에 딸린 필드</span>
			</Branch>
			<span className="ms-4 flex">
				<Branch variant="tree">
					<span className="truncate">하위 폴더</span>
				</Branch>
			</span>
		</div>
	),
};
