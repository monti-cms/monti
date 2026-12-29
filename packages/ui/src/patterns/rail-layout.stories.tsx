import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { expect, fn } from "storybook/test";
import { SegmentedControl } from "../foundation.ts";
import { PageSection } from "./page-shell.tsx";
import { RailItem, RailLayout } from "./rail-layout.tsx";

const pickAuthors = fn();

const meta = {
	title: "Components/Layout/RailLayout",
	component: RailLayout,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="bg-block p-6">
				<Story />
			</div>
		),
	],
	args: {
		label: "컬렉션",
		rail: (
			<>
				<RailItem active count={8}>
					글
				</RailItem>
				<RailItem count={2} onClick={pickAuthors}>
					작성자
				</RailItem>
				<RailItem count={12}>아주 긴 이름을 가진 컬렉션은 끝을 줄인다</RailItem>
				<RailItem icon={Plus}>새 컬렉션</RailItem>
			</>
		),
		children: (
			<PageSection
				title="글"
				actions={
					<SegmentedControl
						aria-label="보기"
						defaultValue="info"
						options={[
							{ value: "info", label: "기본" },
							{ value: "fields", label: "필드" },
						]}
					/>
				}
			>
				<p className="m-0 text-type-control">고른 컬렉션의 상세가 남은 폭을 채운다.</p>
			</PageSection>
		),
	},
} satisfies Meta<typeof RailLayout>;
export default meta;

type Story = StoryObj<typeof meta>;

const boxOf = (element: Element | null) => (element as HTMLElement).getBoundingClientRect();

export const Default: Story = {
	name: "기본 · 168px 레일과 상세",
	decorators: [
		(Story) => (
			<div className="w-220">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, canvasElement, userEvent }) => {
		const rail = canvas.getByRole("navigation", { name: "컬렉션" });
		await expect(rail.offsetWidth).toBe(168);
		await expect(boxOf(canvasElement.querySelector('[data-slot="rail-layout-detail"]')).top).toBe(boxOf(rail).top);
		await expect(canvas.getByRole("button", { name: "글 8" })).toHaveAttribute("aria-current", "true");
		await userEvent.click(canvas.getByRole("button", { name: "작성자 2" }));
		await expect(pickAuthors).toHaveBeenCalled();
	},
};

export const Narrow: Story = {
	name: "좁은 칸 · 레일이 위로 접힌다",
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		const rail = canvas.getByRole("navigation", { name: "컬렉션" });
		const detail = canvasElement.querySelector('[data-slot="rail-layout-detail"]');
		await expect(boxOf(detail).width).toBe(320);
		await expect(boxOf(detail).top).toBeGreaterThan(boxOf(rail).bottom);
	},
};
