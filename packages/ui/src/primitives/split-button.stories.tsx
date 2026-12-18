import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { MenuItem } from "../components/ui/dropdown-menu.tsx";
import { Icon } from "./icon.tsx";
import { SplitButton } from "./split-button.tsx";

const meta = {
	title: "Components/Actions/SplitButton",
	component: SplitButton,
	args: {
		children: (
			<>
				<Icon icon={Plus} />새 글
			</>
		),
		menuLabel: "더 많은 만들기 방법",
		menu: (
			<>
				<MenuItem>템플릿으로 시작하기</MenuItem>
				<MenuItem>가져오기</MenuItem>
			</>
		),
		onClick: fn(),
	},
} satisfies Meta<typeof SplitButton>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "더 많은 만들기 방법" }));
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "가져오기" })).toBeVisible());
	},
};

export const Disabled: Story = { name: "꺼짐", args: { disabled: true } };
