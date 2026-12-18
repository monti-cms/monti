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

export const Fade: Story = {
	name: "아래 끝 흐리기",
	args: { fade: true },
	play: async ({ canvas, canvasElement }) => {
		const viewport = canvasElement.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		await expect(viewport).toHaveClass("scroll-fade-bottom");
		// 흐림의 길이는 아래에 남은 거리를 넘지 않는다. 그 거리는 Base UI가 이 변수로 준다.
		const left = () => Number.parseFloat(getComputedStyle(viewport).getPropertyValue("--scroll-area-overflow-y-end"));
		await waitFor(() => expect(left()).toBeGreaterThan(32));
		viewport.scrollTop = viewport.scrollHeight;
		await waitFor(() => expect(left()).toBe(0));
		// 스크롤하지 않고 글이 늘어나도 다시 흐려진다.
		(canvas.getByText("스크롤 줄 1").parentElement as HTMLElement).style.paddingBottom = "64px";
		await waitFor(() => expect(left()).toBeGreaterThan(32));
	},
};
