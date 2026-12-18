import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button } from "./button.tsx";
import { Tooltip, TooltipProvider } from "./tooltip.tsx";

const meta = {
	title: "Components/Overlays/Tooltip",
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
		await waitFor(() => expect(screen.getByText("글 설정")).toBeVisible());
	},
};
