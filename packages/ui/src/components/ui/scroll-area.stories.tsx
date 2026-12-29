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

/** 초점 고리는 키보드로 들어왔을 때만 선다. 글을 누른 뒤 방향키로 스크롤하는 동안에는 서지 않는다. */
export const KeyboardFocusRing: Story = {
	name: "초점 고리 · 키보드로 들어왔을 때만",
	play: async ({ canvas, canvasElement, userEvent }) => {
		const area = canvasElement.querySelector('[data-slot="scroll-area"]') as HTMLElement;
		const viewport = canvasElement.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		const rings = () => getComputedStyle(area).boxShadow.includes("2px");
		await waitFor(() => expect(viewport.tabIndex).toBe(0));
		await userEvent.tab();
		await expect(viewport).toHaveFocus();
		await waitFor(() => expect(rings()).toBe(true));
		await userEvent.click(canvas.getByText("스크롤 줄 1"));
		await userEvent.keyboard("{ArrowDown}");
		await expect(viewport).toHaveFocus();
		await waitFor(() => expect(rings()).toBe(false));
		await userEvent.tab();
		await expect(viewport).not.toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(viewport).toHaveFocus();
		await waitFor(() => expect(rings()).toBe(true));
	},
};

const thumbInset = (root: HTMLElement) => {
	const area = root.querySelector('[data-slot="scroll-area"]') as HTMLElement;
	const bar = root.querySelector('[data-slot="scroll-area-scrollbar"]') as HTMLElement;
	return Math.round(
		Number.parseFloat(getComputedStyle(bar).paddingTop) +
			bar.getBoundingClientRect().top -
			area.getBoundingClientRect().top,
	);
};

/** 기본: 스크롤 막대는 위아래 4px만 비우고 칸 끝까지 닿는다(평평한 머리 줄 아래 · 원문 카드 안). */
export const TrackEdges: Story = {
	name: "스크롤 막대 · 위아래 4px",
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(thumbInset(canvasElement)).toBe(4));
	},
};

/** `layout="page"`(24px 모서리 판 바로 안의 PageShell 본문)만 위아래 12px을 비워 판 모서리를 피한다. */
export const PageTrack: Story = {
	name: "스크롤 막대 · 쪽 본문 12px",
	args: { layout: "page" },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(thumbInset(canvasElement)).toBe(12));
	},
};

/** `corner="none"`: 이미 잘린 틀 안의 평평한 칸(SourceSplit의 두 칸)은 모서리를 깎지 않는다. */
export const FlatCorner: Story = {
	name: "모서리 없음",
	args: { corner: "none" },
	decorators: [
		(Story) => (
			<div className="flex h-40 w-64 flex-col bg-block">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const area = canvasElement.querySelector('[data-slot="scroll-area"]') as HTMLElement;
		await expect(getComputedStyle(area).borderTopLeftRadius).toBe("0px");
	},
};
