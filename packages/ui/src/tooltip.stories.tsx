import { Button, Icon } from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings } from "lucide-react";
import { expect, screen } from "storybook/test";
import { Tooltip, TooltipProvider } from "./tooltip.tsx";

const meta = {
	component: Tooltip,
	decorators: [
		(Story) => (
			<TooltipProvider delay={0}>
				<div className="flex min-h-24 items-end">
					<Story />
				</div>
			</TooltipProvider>
		),
	],
	args: {
		label: "글 설정",
		children: (
			<Button variant="quiet" iconOnly aria-label="글 설정">
				<Icon icon={Settings} />
			</Button>
		),
	},
} satisfies Meta<typeof Tooltip>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.hover(canvas.getByRole("button", { name: "글 설정" }));
		await expect(await screen.findByText("글 설정")).toBeVisible();
	},
};
