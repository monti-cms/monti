import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpRight } from "lucide-react";
import { expect } from "storybook/test";
import { ButtonLink } from "./button-link.tsx";
import { Icon } from "./icon.tsx";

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

export const IconOnly: Story = {
	name: "아이콘만 · 크기마다 정사각이다",
	args: { "aria-label": "원문", children: <Icon icon={ArrowUpRight} size="sm" /> },
	render: (args) => (
		<div className="flex items-center gap-2">
			<ButtonLink {...args} iconOnly />
			<ButtonLink {...args} iconOnly variant="quiet" size="sm" />
			<ButtonLink {...args} iconOnly variant="quiet" size="xs" />
		</div>
	),
	play: async ({ canvas }) => {
		const sizes = canvas.getAllByRole("link", { name: "원문" }).map((link) => [link.offsetWidth, link.offsetHeight]);
		await expect(sizes).toEqual([
			[32, 32],
			[28, 28],
			[24, 24],
		]);
	},
};
