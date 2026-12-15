import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Radio, RadioGroup } from "./radio-group.tsx";

const meta = {
	title: "Components/RadioGroup",
	component: RadioGroup,
	args: {
		defaultValue: "translated",
		"aria-label": "주소에 언어 표시",
		children: (
			<>
				<Radio value="translated" label="번역만" />
				<Radio value="always" label="항상" />
				<Radio value="ai" label="AI가 고르자고 함" ai />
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

export const AiChosen: Story = {
	name: "AI가 제안함",
	args: { defaultValue: "ai" },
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
