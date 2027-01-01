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
				<ImpactItem name="영어 (en)" tag="언어 빼기" tone="neutral">
					언어 선택에서 숨겨지고, 저장된 번역 글은 남아요.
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
	name: "기본 · 삭제와 일반 변경의 색이 다르고 항목 사이 구분선이 바탕과 구분된다",
	play: async ({ canvas, canvasElement }) => {
		const items = canvas.getAllByRole("listitem");
		await expect(items).toHaveLength(2);
		const colors = ["언어 빼기", "분기 삭제"].map((tag) => getComputedStyle(canvas.getByText(tag)).color);
		await expect(new Set(colors).size).toBe(2);
		const surface = canvasElement.querySelector('[data-monti-surface="popover"]') as HTMLElement;
		const divider = getComputedStyle(items[0] as HTMLElement);
		await expect(divider.borderBottomWidth).toBe("1px");
		await expect(divider.borderBottomColor).not.toBe(getComputedStyle(surface).backgroundColor);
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
