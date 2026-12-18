import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Radio, RadioGroup } from "./radio-group.tsx";

const meta = {
	title: "Components/Forms/RadioGroup",
	component: RadioGroup,
	args: {
		defaultValue: "translated",
		"aria-label": "주소에 언어 표시",
		children: (
			<>
				<Radio value="translated" label="번역만" />
				<Radio value="always" label="항상" />
				<Radio value="never" label="안 함" disabled />
			</>
		),
	},
} satisfies Meta<typeof RadioGroup>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("radio", { name: "항상" }));
		await expect(canvas.getByRole("radio", { name: "항상" })).toBeChecked();
	},
};

export const Invalid: Story = {
	name: "오류",
	args: {
		defaultValue: undefined,
		children: (
			<>
				<Radio value="translated" label="번역만" aria-invalid />
				<Radio value="always" label="항상" aria-invalid />
			</>
		),
	},
};

export const Badge: Story = {
	name: "둥근 표시 · 카드 위",
	args: {
		defaultValue: "cover-2",
		"aria-label": "표지 이미지",
		children: (
			<div className="flex items-center gap-4 rounded-block bg-fill p-4">
				<Radio variant="badge" value="cover-1" aria-label="표지 1.jpg" />
				<Radio variant="badge" value="cover-2" aria-label="표지 2.jpg" />
			</div>
		),
	},
	play: async ({ canvas, userEvent }) => {
		const badge = canvas.getByRole("radio", { name: "표지 1.jpg" });
		await expect(badge.offsetWidth).toBe(24);
		await userEvent.click(badge);
		await expect(badge).toBeChecked();
		await expect(canvas.getByRole("radio", { name: "표지 2.jpg" })).not.toBeChecked();
	},
};
