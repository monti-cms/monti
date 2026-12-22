import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Checkbox } from "./checkbox.tsx";

const meta = {
	title: "Components/Forms/Checkbox",
	component: Checkbox,
	args: { label: "공개" },
} satisfies Meta<typeof Checkbox>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const box = canvas.getByRole("checkbox", { name: "공개" });
		await userEvent.click(box);
		await expect(box).toBeChecked();
	},
};

export const States: Story = {
	name: "상태",
	render: () => (
		<div className="flex flex-wrap items-center gap-4">
			<Checkbox label="선택 안 함" />
			<Checkbox label="선택함" defaultChecked />
			<Checkbox label="일부" indeterminate checked />
			<Checkbox label="꺼진 칸" disabled />
			<Checkbox label="오류" aria-invalid />
		</div>
	),
};

export const Badge: Story = {
	name: "둥근 표시 · 카드 위",
	render: () => (
		<div className="flex items-center gap-4 rounded-block bg-fill p-4">
			<Checkbox variant="badge" aria-label="표지 1.jpg 고르기" />
			<Checkbox variant="badge" aria-label="표지 2.jpg 고르기" defaultChecked />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const badge = canvas.getByRole("checkbox", { name: "표지 1.jpg 고르기" });
		await expect(badge.offsetWidth).toBe(24);
		await userEvent.click(badge);
		await expect(badge).toBeChecked();
	},
};

const toggled = fn();

export const ShiftToggle: Story = {
	name: "onToggle은 Shift를 누른 채 눌렀는지 함께 알리고, 그때 글자가 골라지지 않는다",
	render: () => (
		<div>
			<p>첫 줄 글자</p>
			<Checkbox aria-label="첫 글 고르기" onToggle={toggled} />
			<p>둘째 줄 글자</p>
			<Checkbox aria-label="둘째 글 고르기" onToggle={toggled} />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		toggled.mockClear();
		await userEvent.click(canvas.getByRole("checkbox", { name: "첫 글 고르기" }));
		await userEvent.keyboard("{Shift>}");
		await userEvent.click(canvas.getByRole("checkbox", { name: "둘째 글 고르기" }));
		canvas.getByRole("checkbox", { name: "첫 글 고르기" }).focus();
		await userEvent.keyboard("[Space]");
		await userEvent.keyboard("{/Shift}");
		await expect(toggled.mock.calls).toEqual([
			[true, { shiftKey: false }],
			[true, { shiftKey: true }],
			[false, { shiftKey: true }],
		]);
		const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true, shiftKey: true });
		canvas.getByRole("checkbox", { name: "둘째 글 고르기" }).dispatchEvent(press);
		await expect(press.defaultPrevented).toBe(true);
	},
};
