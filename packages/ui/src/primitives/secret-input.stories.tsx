import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SecretInput } from "./secret-input.tsx";

const meta = {
	title: "Components/Forms/SecretInput",
	component: SecretInput,
	args: { "aria-label": "API 키", defaultValue: "sk-monti-1234", size: "md" },
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof SecretInput>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const toggle = canvas.getByRole("button", { name: "값 보기" });
		await userEvent.click(toggle);
		await expect(toggle).toHaveAccessibleName("값 숨기기");
		await expect(canvas.getByRole("textbox", { name: "API 키" })).toHaveValue("sk-monti-1234");
	},
};

export const Labels: Story = {
	name: "보기 버튼 이름 바꾸기",
	args: { showLabel: "Show value", hideLabel: "Hide value" },
	play: async ({ canvas, userEvent }) => {
		const toggle = canvas.getByRole("button", { name: "Show value" });
		await userEvent.click(toggle);
		await expect(toggle).toHaveAccessibleName("Hide value");
	},
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<SecretInput {...args} size="sm" />
			<SecretInput {...args} size="md" />
		</div>
	),
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<SecretInput {...args} aria-invalid />
			<SecretInput {...args} disabled />
		</div>
	),
};
