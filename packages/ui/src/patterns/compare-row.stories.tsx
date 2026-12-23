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
