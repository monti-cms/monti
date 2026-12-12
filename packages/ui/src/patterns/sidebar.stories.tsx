import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { DemoSidebarFooter, DemoSidebarGroups } from "../stories/demo.tsx";
import { Sidebar, SidebarGroup, SidebarItem } from "./sidebar.tsx";

const meta = {
	title: "Patterns/Sidebar",
	component: Sidebar,
	subcomponents: { SidebarGroup, SidebarItem },
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-190 gap-3 bg-surface-0 p-3">
				<Story />
			</div>
		),
	],
	args: {
		siteName: "Monti 블로그",
		onToggle: fn(),
		footer: <DemoSidebarFooter />,
		children: <DemoSidebarGroups active="posts" />,
	},
} satisfies Meta<typeof Sidebar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "글 보는 중",
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("button", { current: "page" })).toHaveTextContent("글");
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 접기" }));
		await expect(args.onToggle).toHaveBeenCalledOnce();
	},
};

export const SettingsActive: Story = {
	name: "설정 보는 중",
	args: { children: <DemoSidebarGroups active="settings" /> },
};

export const WithoutToggle: Story = {
	name: "접기 버튼 없음",
	args: { onToggle: undefined, footer: undefined },
};
