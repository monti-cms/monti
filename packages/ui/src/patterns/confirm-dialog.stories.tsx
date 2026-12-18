import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { ConfirmDialog } from "./dialog.tsx";

const meta = {
	title: "Components/Overlays/ConfirmDialog",
	component: ConfirmDialog,
	// 열린 확인 창이 문서 쪽 전체를 덮지 않게 이야기마다 제 틀에 그린다.
	parameters: { docs: { story: { inline: false, iframeHeight: 320 } } },
	args: {
		open: true,
		title: "지금 발행할까요?",
		description: "발행하면 바로 사이트에 보여요.",
		confirmLabel: "발행하기",
		onConfirm: fn(),
		onOpenChange: fn(),
	},
} satisfies Meta<typeof ConfirmDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args }) => {
		await userEvent.click(await screen.findByRole("button", { name: "발행하기" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

export const Guards: Story = {
	name: "취소나 확인으로만 끝난다",
	play: async ({ args }) => {
		const dialog = await screen.findByRole("alertdialog", { name: "지금 발행할까요?" });
		await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
		const overlay = document.querySelector<HTMLElement>('[data-slot="alert-dialog-overlay"]');
		await expect(overlay).not.toBeNull();
		await userEvent.click(overlay as HTMLElement);
		await expect(args.onOpenChange).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		await expect(args.onOpenChange).toHaveBeenCalledWith(false);
	},
};

export const Danger: Story = {
	name: "위험",
	args: {
		danger: true,
		title: "이 글을 휴지통으로 옮길까요?",
		description: "휴지통에서 30일 동안 되살릴 수 있어요.",
		confirmLabel: "휴지통으로",
	},
	play: async ({ args }) => {
		await userEvent.click(await screen.findByRole("button", { name: "취소" }));
		await expect(args.onOpenChange).toHaveBeenCalledWith(false);
		await expect(args.onConfirm).not.toHaveBeenCalled();
	},
};
