import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CompareRow } from "./compare-row.tsx";

const meta = {
	title: "Components/Display/CompareRow",
	component: CompareRow,
	args: { label: "요약", mine: "봄 신상품을 소개합니다", latest: "봄 신상품 안내" },
	render: (args) => (
		<div className="w-120">
			<CompareRow {...args} />
		</div>
	),
} satisfies Meta<typeof CompareRow>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "내 작업본과 최신본",
	play: async ({ canvasElement }) => {
		const mine = canvasElement.querySelector<HTMLElement>('[data-slot="compare-mine"]');
		const latest = canvasElement.querySelector<HTMLElement>('[data-slot="compare-latest"]');
		await expect(mine?.getBoundingClientRect().top).toBe(latest?.getBoundingClientRect().top);
	},
};

export const Mono: Story = {
	name: "고정폭 값(슬러그)",
	args: { label: "슬러그", mine: "spring-news", latest: "spring-sale", mono: true },
};

const LONG_URL =
	"https://example.com/docs/2027/01/a-very-long-address-without-any-space-that-never-breaks?utm_source=newsletter";

/** 충돌 창의 좁은 칸에서도 끊을 곳이 없는 긴 주소가 상자를 넘어 옆 칸에 겹치지 않는다. */
export const LongUrl: Story = {
	name: "끊을 곳 없는 긴 주소 · 상자 안에서 줄바꿈",
	args: { label: "링크", mine: LONG_URL, latest: <p className="m-0">{LONG_URL}</p> },
	render: (args) => (
		<div className="w-76">
			<CompareRow {...args} />
		</div>
	),
	play: async ({ canvasElement }) => {
		const boxes = [
			...canvasElement.querySelectorAll<HTMLElement>('[data-slot="compare-mine"], [data-slot="compare-latest"]'),
		];
		await expect(boxes).toHaveLength(2);
		for (const box of boxes) await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
		const [mine, latest] = boxes.map((box) => box.getBoundingClientRect()) as [DOMRect, DOMRect];
		await expect(mine.width).toBe(latest.width);
		await expect(mine.right).toBeLessThan(latest.left);
	},
};

export const Lines: Story = {
	name: "여러 줄 본문",
	args: {
		label: "본문",
		mine: (
			<>
				<p className="m-0">첫 문단</p>
				<p className="m-0">둘째 문단</p>
			</>
		),
		latest: "—",
	},
};
