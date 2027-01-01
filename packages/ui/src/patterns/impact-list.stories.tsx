import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { ImpactItem, ImpactList } from "./impact-list.tsx";

const LONG_NAME = "WithoutAnySpacesSoItCannotBeBrokenAtAWordBoundaryAndKeepsRunning › 아주 긴 이름을 가진 하위 필드";

const meta = {
	title: "Components/Layout/ImpactList",
	component: ImpactList,
	// 확인 대화상자의 본문 폭과 바탕.
	decorators: [
		(Story) => (
			<div data-monti-surface="popover" className="w-86 rounded-block bg-popover p-5">
				<Story />
			</div>
		),
	],
	args: {
		children: (
			<>
				<ImpactItem
					name={
						<span className="inline-flex items-baseline gap-2">
							<span>영어</span> <span className="font-mono text-ink-soft text-type-caption">en</span>
						</span>
					}
					tag="원문으로 정하기"
					tone="neutral"
				>
					새 글의 기본 언어가 바뀌고, 기존 글은 유지돼요.
				</ImpactItem>
				<ImpactItem name="글 › 머리 › 영상" tag="분기 삭제" tone="danger">
					하위 필드 2개와 값이 지워지고 되돌릴 수 없어요.
				</ImpactItem>
			</>
		),
	},
} satisfies Meta<typeof ImpactList>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 삭제와 일반 변경의 뱃지 색이 바탕과 서로 구분된다",
	play: async ({ canvas, canvasElement }) => {
		const items = canvas.getAllByRole("listitem");
		await expect(items).toHaveLength(2);
		const surface = getComputedStyle(
			canvasElement.querySelector('[data-monti-surface="popover"]') as HTMLElement,
		).backgroundColor;
		const styles = ["원문으로 정하기", "분기 삭제"].map((tag) => getComputedStyle(canvas.getByText(tag)));
		await expect(new Set(styles.map((s) => s.color)).size).toBe(2);
		await expect(new Set(styles.map((s) => s.backgroundColor)).size).toBe(2);
		for (const style of styles) await expect(style.backgroundColor).not.toBe(surface);
	},
};

export const Dark: Story = { ...Default, name: "어두운 화면", globals: { theme: "dark" } };

export const LongName: Story = {
	name: "긴 이름 · 줄을 바꿔 끝까지 보이고 작업 이름의 칸을 침범하지 않는다",
	args: {
		children: (
			<ImpactItem name={LONG_NAME} tag="필드 삭제" tone="danger">
				모든 글에서 이 값이 지워지고 되돌릴 수 없어요.
			</ImpactItem>
		),
	},
	play: async ({ canvas }) => {
		const [name, tag] = [canvas.getByText(LONG_NAME), canvas.getByText("필드 삭제")];
		await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
		await expect(name.offsetHeight).toBeGreaterThan(tag.offsetHeight * 2);
		await expect(name.getBoundingClientRect().right).toBeLessThan(tag.getBoundingClientRect().left);
	},
};
