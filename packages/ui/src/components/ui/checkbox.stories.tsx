import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Checkbox } from "./checkbox.tsx";

const meta = {
	title: "Components/Checkbox",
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
			<Checkbox label="AI가 켜자고 함" ai defaultChecked />
			<Checkbox label="AI가 끄자고 함" ai />
			<Checkbox label="꺼진 칸" disabled />
			<Checkbox label="오류" aria-invalid />
		</div>
	),
};
