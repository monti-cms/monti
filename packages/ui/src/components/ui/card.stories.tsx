import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card } from "./card.tsx";

const meta = {
	title: "Components/Card",
	component: Card,
	args: { surface: "block", children: "카드 내용" },
} satisfies Meta<typeof Card>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Surfaces: Story = {
	name: "바탕",
	render: () => (
		<div className="grid grid-cols-3 gap-6">
			<Card surface="frame">
				<strong>frame 틀</strong>
				<div className="text-ink-soft text-type-caption">앱 바탕 · Monti 창</div>
			</Card>
			<Card surface="block">
				<strong>block 흰 판</strong>
				<div className="text-ink-soft text-type-caption">목록 · 편집이 놓이는 판</div>
			</Card>
			<Card surface="popover">
				<strong>popover 떠 있는 판</strong>
				<div className="text-ink-soft text-type-caption">메뉴 · 선택 목록 · 알림</div>
			</Card>
		</div>
	),
};
