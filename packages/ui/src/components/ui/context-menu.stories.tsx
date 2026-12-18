import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilePlus2 } from "lucide-react";
import { expect, fireEvent, screen, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from "./context-menu.tsx";

const meta = {
	title: "Components/Overlays/ContextMenu",
	component: ContextMenu,
	args: {
		trigger: (
			<div className="flex h-36 w-72 items-center justify-center rounded-block border border-line border-dashed bg-block text-ink-soft text-type-menu">
				여기를 우클릭해 보세요
			</div>
		),
		children: (
			<>
				<ContextMenuItem>새 글</ContextMenuItem>
				<ContextMenuItem>새 폴더</ContextMenuItem>
				<ContextMenuSeparator />
				<ContextMenuItem danger>휴지통으로</ContextMenuItem>
			</>
		),
	},
} satisfies Meta<typeof ContextMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas }) => {
		const target = canvas.getByText("여기를 우클릭해 보세요");
		fireEvent.contextMenu(target, { clientX: 80, clientY: 60 });
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "새 폴더" })).toBeVisible());
	},
};

const LONG_NAME = "아주 긴 템플릿 이름 ".repeat(20).trim();

export const LongItem: Story = {
	name: "긴 항목: 판은 320px을 넘지 않고 글자를 말줄임한다",
	args: {
		children: (
			<>
				<ContextMenuItem>새 글</ContextMenuItem>
				<ContextMenuItem>
					<Icon icon={FilePlus2} size="sm" />
					{LONG_NAME}로 시작하기
				</ContextMenuItem>
			</>
		),
	},
	play: async ({ canvas }) => {
		fireEvent.contextMenu(canvas.getByText("여기를 우클릭해 보세요"), { clientX: 80, clientY: 60 });
		const item = await screen.findByRole("menuitem", { name: `${LONG_NAME}로 시작하기` });
		await waitFor(() => expect(item).toBeVisible());
		const menu = screen.getByRole("menu");
		await expect(menu.offsetWidth).toBeLessThanOrEqual(320);
		await expect(menu.scrollWidth).toBe(menu.clientWidth);
		await expect(item.offsetHeight).toBe(screen.getByRole("menuitem", { name: "새 글" }).offsetHeight);
	},
};
