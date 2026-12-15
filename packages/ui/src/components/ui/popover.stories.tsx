import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";
import { Button } from "./button.tsx";
import { Input } from "./input.tsx";
import { Popover } from "./popover.tsx";

const meta = {
	title: "Components/Overlays/Popover",
	component: Popover,
	args: {
		title: "링크",
		trigger: <Button>링크 넣기</Button>,
		children: <Input placeholder="https://" aria-label="주소" />,
	},
} satisfies Meta<typeof Popover>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "링크 넣기" }));
		await waitFor(() => expect(screen.getByRole("textbox", { name: "주소" })).toBeVisible());
	},
};
