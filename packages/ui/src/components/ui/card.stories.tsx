import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card } from "./card.tsx";

const meta = {
	title: "Components/Card",
	component: Card,
	args: { level: 1, children: "카드 내용" },
} satisfies Meta<typeof Card>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Levels: Story = {
	name: "깊이 단계",
	render: () => (
		<div className="grid grid-cols-3 gap-6">
			<Card level={0}>
				<strong>0 페이지</strong>
				<div className="text-label text-type-caption">바탕 · 그림자 없음</div>
			</Card>
			<Card level={1}>
				<strong>1 카드 · 사이드바</strong>
				<div className="text-label text-type-caption">아주 옅은 그림자</div>
			</Card>
			<Card level={2}>
				<strong>2 떠 있는 면</strong>
				<div className="text-label text-type-caption">메뉴 · 카드 · 막대 · 대화상자</div>
			</Card>
		</div>
	),
};
