import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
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

const COLLECTIONS = Array.from(
	{ length: 30 },
	(_, index) => `${index + 1}번째 컬렉션 이름이 꽤 길어서 한 줄에 다 들어가지 않음`,
);

export const ManyItems: Story = {
	name: "항목이 많고 이름이 김",
	args: {
		siteName: "아주 긴 이름의 사이트라서 사이드바 머리에서 잘리는 Monti 블로그",
		children: (
			<SidebarGroup>
				{COLLECTIONS.map((name) => (
					<SidebarItem key={name} icon={FileText} count={12_345}>
						{name}
					</SidebarItem>
				))}
			</SidebarGroup>
		),
	},
	play: async ({ canvasElement }) => {
		const bottom = (slot: string) =>
			canvasElement.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect().bottom ?? Number.NaN;
		const nav = canvasElement.querySelector('[data-slot="sidebar-content"]') as HTMLElement;
		await expect(nav.scrollHeight).toBeGreaterThan(nav.clientHeight);
		await expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth);
		// 바닥 칸은 밀려나지 않고 좌우와 같은 12px 여백 위에 선다.
		await expect(bottom("sidebar") - bottom("sidebar-footer")).toBe(12);
	},
};
