import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Button } from "../foundation.ts";
import { RemovedSourcePopover } from "./removed-source-popover.tsx";

const meta = {
	title: "Translation/RemovedSourcePopover",
	tags: ["autodocs"],
	component: RemovedSourcePopover,
	args: {
		onKeep: fn(),
		onRemove: fn(),
		children: "키가 새어 나갔다면 그 키를 지우고 새로 만든다. 지운 키로는 더 부를 수 없다.",
	},
	decorators: [
		(Story) => (
			<div className="flex h-72 items-end">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof RemovedSourcePopover>;
export default meta;

type Story = StoryObj<typeof meta>;

/** `원문 삭제`를 누르면 위로 원문 카드가 열리고, 초점은 `×`나 `번역 삭제`가 아니라 안전한 `번역 유지`에 먼저 선다. */
export const Default: Story = {
	name: "원문 삭제 · 번역 유지",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "원문 삭제" }));
		const dialog = await screen.findByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		await expect(dialog).toHaveAttribute("data-monti-surface", "popover");
		const keep = screen.getByRole("button", { name: "번역 유지" });
		await waitFor(() => expect(keep).toHaveFocus());
		await userEvent.click(keep);
		await expect(args.onKeep).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

/** 지워진 원문은 줄 이름 없이 카드의 우물 안에 빨간 취소선 글자로 선다. 글자에는 따로 상자를 두지 않는다. */
export const RemovedText: Story = {
	name: "지워진 원문 · 우물 안 취소선",
	args: { defaultOpen: true },
	play: async () => {
		const dialog = await screen.findByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		await expect(dialog).not.toHaveTextContent("삭제된 이전 원문");
		const text = dialog.querySelector('[data-slot="removed-source"]') as HTMLElement;
		const style = getComputedStyle(text);
		await expect(style.textDecorationLine).toBe("line-through");
		await expect(style.borderTopWidth).toBe("0px");
		await expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
		// 카드는 95%에서 커지며 열린다. 다 열린 뒤에 잰다.
		await waitFor(() =>
			expect(Math.round(text.getBoundingClientRect().left - dialog.getBoundingClientRect().left)).toBe(25),
		);
	},
};

/** 머리의 `×`는 아무것도 고르지 않고 닫는다. */
export const Close: Story = {
	name: "닫기",
	args: { defaultOpen: true },
	play: async ({ args, userEvent }) => {
		await screen.findByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		await userEvent.click(screen.getByRole("button", { name: "닫기" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await expect(args.onKeep).not.toHaveBeenCalled();
		await expect(args.onRemove).not.toHaveBeenCalled();
	},
};

export const Remove: Story = {
	name: "번역 삭제",
	args: { defaultOpen: true },
	play: async ({ args, userEvent }) => {
		await screen.findByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		await userEvent.click(screen.getByRole("button", { name: "번역 삭제" }));
		await expect(args.onRemove).toHaveBeenCalledOnce();
		await expect(args.onKeep).not.toHaveBeenCalled();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

/**
 * 바깥(바로 가기 단추)이 `initialFocus={false}`로 카드를 열면 초점은 그 단추에 남고, `Esc`로 닫혀도 `원문 삭제`로 옮겨 가지 않는다.
 */
export const NoInitialFocus: Story = {
	name: "바깥에서 열기 · 초점 지킴",
	render: function Render(args) {
		const [open, setOpen] = useState(false);
		return (
			<div className="flex items-end gap-4">
				<RemovedSourcePopover {...args} open={open} onOpenChange={setOpen} initialFocus={false} />
				<Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
					바뀜 1
				</Button>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const jump = canvas.getByRole("button", { name: "바뀜 1" });
		await userEvent.click(jump);
		await screen.findByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		// 카드가 다 열린 뒤에도 초점은 바깥 단추에 남는다.
		await new Promise((done) => setTimeout(done, 300));
		await expect(jump).toHaveFocus();
		await expect(screen.getByRole("button", { name: "번역 유지" })).not.toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await new Promise((done) => setTimeout(done, 300));
		await expect(jump).toHaveFocus();
	},
};

export const LongSource: Story = {
	name: "긴 이전 원문",
	args: {
		defaultOpen: true,
		children:
			"관리자 화면에서 API 키를 만들고, 그 키를 서버의 환경 변수에 넣은 뒤 다시 시작하면 Monti가 모델을 부를 수 있다. 키는 만든 직후 한 번만 보이므로 바로 안전한 곳에 적어 둔다. https://example.com/docs/settings/connections/api-keys",
	},
};
