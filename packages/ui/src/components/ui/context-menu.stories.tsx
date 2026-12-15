import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, waitFor } from "storybook/test";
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
