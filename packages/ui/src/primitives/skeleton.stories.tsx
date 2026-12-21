import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Skeleton } from "./skeleton.tsx";

const meta = {
	title: "Components/Feedback/Skeleton",
	component: Skeleton,
	args: { corner: "mark", height: "text" },
	render: (args) => (
		<div className="w-36">
			<Skeleton {...args} />
		</div>
	),
} satisfies Meta<typeof Skeleton>;
export default meta;

type Story = StoryObj<typeof meta>;

export const TextLine: Story = {
	name: "글 줄 · 감싼 칸 폭을 채운다",
	play: async ({ canvasElement }) => {
		const bar = canvasElement.querySelector<HTMLElement>('[data-slot="skeleton"]');
		await expect([bar?.offsetWidth, bar?.offsetHeight, bar?.getAttribute("aria-hidden")]).toEqual([144, 14, "true"]);
	},
};

export const Shapes: Story = {
	name: "모서리 · 높이 · 움직임",
	render: () => (
		<div className="flex w-60 flex-col gap-3">
			<Skeleton corner="mark" height="line" motion="delayed" />
			<Skeleton corner="control" height="control" motion="pulse" />
			<div className="h-24">
				<Skeleton corner="block" />
			</div>
		</div>
	),
	play: async ({ canvasElement }) => {
		const heights = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="skeleton"]')].map(
			(el) => el.offsetHeight,
		);
		await expect(heights).toEqual([16, 32, 96]);
	},
};
