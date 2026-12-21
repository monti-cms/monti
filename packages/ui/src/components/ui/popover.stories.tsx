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

/** `side="top"`이면 여는 버튼 위에 선다. */
export const Top: Story = {
	name: "위쪽에 열기",
	args: { side: "top" },
	decorators: [
		(Story) => (
			<div className="flex h-56 items-end">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "링크 넣기" });
		await userEvent.click(trigger);
		const dialog = await screen.findByRole("dialog", { name: "링크" });
		await waitFor(() =>
			expect(dialog.getBoundingClientRect().bottom).toBeLessThanOrEqual(trigger.getBoundingClientRect().top),
		);
	},
};
