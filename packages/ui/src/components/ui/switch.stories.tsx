import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Switch } from "./switch.tsx";

const meta = {
	title: "Components/Switch",
	component: Switch,
	args: { label: "댓글 받기" },
} satisfies Meta<typeof Switch>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const control = canvas.getByRole("switch", { name: "댓글 받기" });
		await userEvent.click(control);
		await expect(control).toBeChecked();
	},
};

export const States: Story = {
	name: "상태",
	render: () => (
		<div className="flex flex-wrap items-center gap-4">
			<Switch label="꺼짐" />
			<Switch label="켜짐" defaultChecked />
			<Switch label="AI가 켜자고 함" ai defaultChecked />
			<Switch label="AI가 끄자고 함" ai />
			<Switch label="꺼진 컨트롤" disabled />
			<Switch label="오류" aria-invalid />
		</div>
	),
};
