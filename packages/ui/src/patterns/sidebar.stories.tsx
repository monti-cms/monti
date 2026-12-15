import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { MontiEyes } from "../foundation.ts";
import { DemoSidebarFooter, DemoSidebarGroups } from "../stories/demo.tsx";
import { Sidebar, SidebarGroup, SidebarItem } from "./sidebar.tsx";

const meta = {
	title: "Components/Layout/Sidebar",
	component: Sidebar,
	subcomponents: { SidebarGroup, SidebarItem },
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-190 gap-3 bg-frame p-3">
				<Story />
			</div>
		),
	],
	args: {
		brand: <MontiEyes size="sm" />,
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

export const Collapsed: Story = {
	name: "접힘(아이콘 줄)",
	args: { collapsed: true, toggleLabel: "사이드바 열기" },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByText("Monti 블로그")).toBeNull();
		await userEvent.hover(canvas.getByRole("button", { name: "태그" }));
		// 툴팁은 투명한 데서 서서히 나타나므로 다 보일 때까지 기다린다.
		await waitFor(() => expect(screen.getByText("12")).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 열기" }));
		await expect(args.onToggle).toHaveBeenCalledOnce();
	},
};
