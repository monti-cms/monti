import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { BlockFallbackCard } from "./block-fallback-card.tsx";

const meta = {
	title: "Editor/BlockFallbackCard",
	component: BlockFallbackCard,
	parameters: { layout: "padded" },
	args: { name: "callout" },
} satisfies Meta<typeof BlockFallbackCard>;
export default meta;

type Story = StoryObj<typeof meta>;

export const States: Story = {
	name: "컴포넌트 없음 · 그리지 못함 · 긴 속성",
	render: () => (
		<div className="flex w-120 flex-col gap-4">
			<BlockFallbackCard name="callout" summary="tone: warning · title: 주의">
				<p className="m-0 text-type-body">안의 글은 그대로 고친다.</p>
			</BlockFallbackCard>
			<BlockFallbackCard name="metric" summary="value: 42" />
			<BlockFallbackCard name="banner" notice="이 블록을 그리지 못했어요">
				<p className="m-0 text-type-body">안의 글은 그대로 고친다.</p>
			</BlockFallbackCard>
			<BlockFallbackCard
				name="veryLongCustomBlockTypeNameThatKeepsGoing"
				notice="이 블록을 그리지 못했어요"
				summary={`source: ${"\\int_0^1 x^2 dx + ".repeat(8)}`}
			/>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const cards = [...canvasElement.querySelectorAll('[data-slot="block-fallback-card"]')];
		await expect(cards.map((card) => card.getAttribute("data-tone"))).toEqual([null, null, "danger", "danger"]);
		// 안의 글이 없으면 빈 자리를 두지 않는다.
		await expect(cards[1]?.querySelector('[data-slot="block-fallback-content"]')).toBeNull();
		// 속성이 길어도 까닭은 줄이지 않는다.
		const notice = canvas.getAllByText("이 블록을 그리지 못했어요").at(-1) as HTMLElement;
		await expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth);
	},
};
