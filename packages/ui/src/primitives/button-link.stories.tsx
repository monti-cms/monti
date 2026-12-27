import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { ButtonLink } from "./button-link.tsx";

const meta = {
	title: "Components/Actions/ButtonLink",
	component: ButtonLink,
	args: { href: "#/tools/keys", children: "API 키 추가하기" },
} satisfies Meta<typeof ButtonLink>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "모양",
	render: (args) => (
		<div className="flex items-center gap-2">
			<ButtonLink {...args} variant="primary" />
			<ButtonLink {...args} />
			<ButtonLink {...args} variant="quiet" size="xs" />
		</div>
	),
	play: async ({ canvas }) => {
		const [link] = canvas.getAllByRole("link", { name: "API 키 추가하기" });
		await expect(link).toHaveAttribute("href", "#/tools/keys");
	},
};
