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

export const WithBody: Story = {
	name: "덧붙인 내용 · 머리 · 본문 · 버튼 3구획이 선으로 나뉜다",
	args: {
		title: "v3으로 복원할까요?",
		description: "발행하지 않은 작업본을 덮어써요.",
		confirmLabel: "복원",
		children: (
			<ul className="m-0 flex flex-col gap-1 ps-4 text-ink text-type-menu">
				<li>삭제된 필드(legacy)는 복원하지 않아요.</li>
				<li>이전 주소가 이미 쓰이고 있어 현재 주소를 유지해요.</li>
			</ul>
		),
	},
	play: async () => {
		const dialog = await screen.findByRole("alertdialog", { name: "v3으로 복원할까요?" });
		const list = await screen.findByRole("list");
		await waitFor(() => expect(list).toBeVisible());
		const surface = getComputedStyle(dialog).backgroundColor;
		const header = getComputedStyle(dialog.querySelector('[data-slot="alert-dialog-header"]') as HTMLElement);
		const footer = getComputedStyle(dialog.querySelector('[data-slot="alert-dialog-footer"]') as HTMLElement);
		await expect([header.borderBottomWidth, footer.borderTopWidth]).toEqual(["1px", "1px"]);
		await expect(header.borderBottomColor).not.toBe(surface);
		await expect(footer.borderTopColor).not.toBe(surface);
	},
};

export const WithBodyDark: Story = { ...WithBody, name: "덧붙인 내용 · 어두운 화면", globals: { theme: "dark" } };

export const Pending: Story = {
	name: "진행 중 · 두 버튼을 막고 닫히지 않는다",
	args: { pending: true },
	play: async ({ args }) => {
		await expect(await screen.findByRole("button", { name: "취소" })).toBeDisabled();
		await expect(screen.getByRole("button", { name: "발행하기" })).toBeDisabled();
		await userEvent.keyboard("{Escape}");
		await expect(args.onOpenChange).not.toHaveBeenCalled();
	},
};
