import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, waitFor } from "storybook/test";
import { Button } from "./button.tsx";
import { Checkbox } from "./checkbox.tsx";
import { Input } from "./input.tsx";
import { Popover, PopoverItem, PopoverRow } from "./popover.tsx";

const meta = {
	title: "Components/Overlays/Popover",
	component: Popover,
	args: {
		title: "링크",
		trigger: <Button>링크 넣기</Button>,
		children: <Input placeholder="https://" aria-label="주소" />,
	},
} satisfies Meta<typeof Popover>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "링크 넣기" }));
		await waitFor(() => expect(screen.getByRole("textbox", { name: "주소" })).toBeVisible());
	},
};

/** `side="top"`이면 여는 버튼 위에 선다. */
export const Top: Story = {
	name: "위쪽에 열기",
	args: { side: "top" },
	decorators: [
		(Story) => (
			<div className="flex h-56 items-end">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "링크 넣기" });
		await userEvent.click(trigger);
		const dialog = await screen.findByRole("dialog", { name: "링크" });
		await waitFor(() =>
			expect(dialog.getBoundingClientRect().bottom).toBeLessThanOrEqual(trigger.getBoundingClientRect().top),
		);
	},
};

export const WithoutTitle: Story = {
	name: "제목 없이 이름만",
	args: { title: undefined, label: "링크" },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "링크 넣기" }));
		const dialog = await screen.findByRole("dialog", { name: "링크" });
		await waitFor(() => expect(dialog).toBeVisible());
		await expect(dialog.querySelector('[data-slot="popover-title"]')).toBeNull();
	},
};

/** 고르기 줄: 전체 폭 체크박스와 끝 단추. 줄 높이 34px. */
export const Rows: Story = {
	name: "고르기 줄",
	args: {
		title: "보일 열",
		trigger: <Button>열 고르기</Button>,
		children: (
			<div className="flex flex-col gap-0.5">
				<PopoverRow>
					<Checkbox fullWidth label="제목" defaultChecked />
				</PopoverRow>
				<PopoverRow>
					<Checkbox fullWidth label="상태" />
				</PopoverRow>
			</div>
		),
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "열 고르기" }));
		await waitFor(() => expect(screen.getByRole("checkbox", { name: "상태" })).toBeVisible());
		const row = screen.getByRole("checkbox", { name: "상태" }).closest<HTMLElement>('[data-slot="popover-row"]');
		await expect(row?.offsetHeight).toBe(34);
	},
};

/**
 * 메뉴처럼 항목을 늘어놓은 팝오버는 `initialFocus="popup"`으로 연다. 눌러서 열면 초점이 창에 있어 첫 항목에 초점 테두리가 서지 않고,
 * 키보드로 열면 첫 항목으로 간다.
 */
export const Items: Story = {
	name: "항목 목록",
	args: {
		title: undefined,
		label: "더 보기",
		initialFocus: "popup",
		trigger: <Button>더 보기</Button>,
		children: (
			<div className="flex flex-col gap-0.5">
				<PopoverItem>형광펜</PopoverItem>
				<PopoverItem selected>글자색</PopoverItem>
			</div>
		),
	},
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "더 보기" });
		await userEvent.click(trigger);
		const dialog = await screen.findByRole("dialog", { name: "더 보기" });
		await waitFor(() => expect(dialog).toHaveFocus());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(trigger).toHaveFocus());

		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(screen.getByRole("button", { name: "형광펜" })).toHaveFocus());
	},
};

function ToggleChoices() {
	const [checked, setChecked] = useState(false);
	return (
		<Popover trigger={<Button>조건 고르기</Button>} label="조건">
			<PopoverItem selected={checked} indicator="check" onClick={() => setChecked((value) => !value)}>
				조건 선택
			</PopoverItem>
		</Popover>
	);
}

export const ToggleSelection: Story = {
	name: "선택 항목: 키보드로 고르고 해제한다",
	render: () => <ToggleChoices />,
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "조건 고르기" });
		trigger.focus();
		await userEvent.keyboard("{Enter}");
		const item = await screen.findByRole("button", { name: "조건 선택", pressed: false });
		await waitFor(() => expect(item).toHaveFocus());
		await userEvent.keyboard("[Space]");
		await expect(screen.getByRole("button", { name: "조건 선택", pressed: true })).toBeVisible();
		await userEvent.keyboard("[Space]");
		await expect(screen.getByRole("button", { name: "조건 선택", pressed: false })).toBeVisible();
	},
};
