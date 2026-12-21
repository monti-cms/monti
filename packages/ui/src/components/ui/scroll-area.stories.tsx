import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { ScrollArea } from "./scroll-area.tsx";

const ROWS = Array.from({ length: 12 }, (_, index) => `스크롤 줄 ${index + 1}`);

const meta = {
	title: "Components/Display/ScrollArea",
	component: ScrollArea,
	decorators: [
		(Story) => (
			<div className="flex h-40 w-64 flex-col rounded-block bg-block">
				<Story />
			</div>
		),
	],
	args: {
		children: (
			<ul className="flex flex-col gap-1 p-3 text-ink text-type-body">
				{ROWS.map((row) => (
					<li key={row}>{row}</li>
				))}
			</ul>
		),
	},
} satisfies Meta<typeof ScrollArea>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

/** 아래에 글이 더 있어도 끝을 흐리지 않고 판의 가장자리에서 그대로 자른다. 더 있다는 것은 떠 있는 스크롤바가 알린다. */
export const HardClip: Story = {
	name: "끝 흐림 없이 자르기",
	play: async ({ canvasElement }) => {
		const viewport = canvasElement.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		await waitFor(() => expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight));
		await expect(getComputedStyle(viewport).maskImage).toBe("none");
	},
};
