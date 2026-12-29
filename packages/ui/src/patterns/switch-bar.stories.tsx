import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Button, Icon, SegmentedControl } from "../foundation.ts";
import { SwitchBar, SwitchBarItem } from "./switch-bar.tsx";

const pickAuthors = fn();

const meta = {
	title: "Components/Navigation/SwitchBar",
	component: SwitchBar,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="bg-block p-6">
				<Story />
			</div>
		),
	],
	args: {
		label: "컬렉션",
		children: (
			<>
				<SwitchBarItem active>글</SwitchBarItem>
				<SwitchBarItem onClick={pickAuthors}>작성자</SwitchBarItem>
				<SwitchBarItem>아주 긴 이름을 가진 컬렉션은 200px에서 끝을 줄인다</SwitchBarItem>
				<Button variant="quiet" size="sm" iconOnly aria-label="새 컬렉션">
					<Icon icon={Plus} size="sm" />
				</Button>
			</>
		),
		end: (
			<SegmentedControl
				aria-label="보기"
				fullWidth
				defaultValue="fields"
				options={[
					{ value: "info", label: "기본" },
					{ value: "fields", label: "필드" },
				]}
			/>
		),
	},
} satisfies Meta<typeof SwitchBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getByRole("button", { name: "글" })).toHaveAttribute("aria-current", "true");
		await expect(getComputedStyle(canvas.getByRole("button", { name: "글" })).fontSize).toBe("13px");
		await userEvent.click(canvas.getByRole("button", { name: "작성자" }));
		await expect(pickAuthors).toHaveBeenCalled();
	},
};

export const Narrow: Story = {
	name: "좁은 칸 · 보기 전환이 다음 줄을 채운다",
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("radiogroup", { name: "보기" }).offsetWidth).toBe(320);
	},
};
