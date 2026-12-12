import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button } from "./button.tsx";
import { Menu, MenuItem, MenuSeparator } from "./dropdown-menu.tsx";

const meta = {
	title: "Components/DropdownMenu",
	component: Menu,
	args: {
		trigger: <Button>정렬</Button>,
		children: (
			<>
				<MenuItem trail={<Icon icon={Check} size="sm" />}>가나다순</MenuItem>
				<MenuItem>가나다 역순</MenuItem>
				<MenuItem disabled>태그 찾기</MenuItem>
				<MenuSeparator />
				<MenuItem danger>휴지통으로</MenuItem>
			</>
		),
	},
} satisfies Meta<typeof Menu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "정렬" }));
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "가나다 역순" })).toBeVisible());
	},
};
