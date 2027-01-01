import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { Divider, Field, Input, SegmentedControl } from "../foundation.ts";
import { FieldList, FieldListItem, FieldRow } from "./field-list.tsx";
import { PageSection } from "./page-shell.tsx";
import { SplitPreview, SplitPreviewBody, SplitPreviewToggle } from "./split-preview.tsx";

type Props = Omit<ComponentProps<typeof SplitPreview>, "children"> &
	ComponentProps<typeof SplitPreviewBody> & {
		label: string;
		width: number;
	};

/** 열림을 들고 있는 칸. `width`는 설정 화면의 상세 칸이 갖는 폭이다. */
function Demo({
	width,
	label,
	title,
	closeLabel,
	preview,
	open: initial,
	onOpenChange,
	sidePanelOpen,
	children,
}: Props) {
	const [open, setOpen] = useState(initial);
	return (
		<div data-monti-surface="block" className="bg-block p-6">
			<div style={{ width }}>
				<SplitPreview
					open={open}
					sidePanelOpen={sidePanelOpen}
					onOpenChange={(next, place) => {
						setOpen(next);
						onOpenChange(next, place);
					}}
				>
					<PageSection
						title="글"
						actions={
							<>
								<SplitPreviewToggle label={label} />
								<Divider orientation="vertical" />
								<SegmentedControl
									aria-label="보기"
									value="fields"
									options={[
										{ value: "info", label: "기본" },
										{ value: "fields", label: "필드" },
									]}
								/>
							</>
						}
					>
						<SplitPreviewBody title={title} closeLabel={closeLabel} preview={preview}>
							{children}
						</SplitPreviewBody>
					</PageSection>
				</SplitPreview>
			</div>
		</div>
	);
}

const meta = {
	title: "Components/Layout/SplitPreview",
	component: SplitPreview,
	render: (args) => <Demo {...args} />,
	args: {
		width: 628,
		label: "미리보기",
		title: "폼 미리보기",
		open: true,
		onOpenChange: fn(),
		preview: (
			<div className="flex flex-col gap-4">
				<Field label="제목">
					<Input size="md" />
				</Field>
				<Field label="요약" help="목록에 보여요">
					<Input size="md" />
				</Field>
			</div>
		),
		children: (
			<FieldList>
				{["제목", "요약"].map((name) => (
					<FieldListItem key={name}>
						<FieldRow name={name} type="텍스트" label={`${name}, 텍스트`} onOpen={() => {}} />
					</FieldListItem>
				))}
			</FieldList>
		),
	},
} satisfies Meta<Props>;
export default meta;

type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

const slotBox = (root: HTMLElement, slot: string) =>
	(root.querySelector(`[data-slot="${slot}"]`) as HTMLElement).getBoundingClientRect();
const queryPanel = (canvas: Play["canvas"]) => canvas.queryByRole("region", { name: "폼 미리보기" });
const toggleOf = (canvas: Play["canvas"]) => canvas.getByRole("button", { name: "미리보기" });

export const Default: Story = {
	name: "기본 · 내용 오른쪽에 284px 미리보기",
	play: async ({ canvasElement }) => {
		const [content, panel] = ["split-preview-content", "split-preview-panel"].map((slot) =>
			slotBox(canvasElement, slot),
		) as [DOMRect, DOMRect];
		await expect([panel.width, panel.top, panel.left - content.right]).toEqual([284, content.top, 16]);
	},
};

export const Closed: Story = {
	name: "닫힘 · 버튼의 자리는 여닫아도 그대로다",
	args: { open: false },
	play: async ({ args, canvas, userEvent }) => {
		const before = toggleOf(canvas).getBoundingClientRect();
		await userEvent.click(toggleOf(canvas));
		await expect(args.onOpenChange).toHaveBeenCalledWith(true, { roomy: true });
		await expect(queryPanel(canvas)).toBeVisible();
		await expect(toggleOf(canvas).getBoundingClientRect()).toEqual(before);
		await userEvent.click(toggleOf(canvas));
		await expect(queryPanel(canvas)).toBeNull();
	},
};

export const CloseReturnsFocus: Story = {
	name: "닫기와 Escape · 초점이 버튼으로 돌아온다",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "닫기" }));
		await waitFor(() => expect(toggleOf(canvas)).toHaveFocus());
		await expect(queryPanel(canvas)).toBeNull();
		await userEvent.click(toggleOf(canvas));
		await userEvent.click(canvas.getByRole("textbox", { name: "제목" }));
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(toggleOf(canvas)).toHaveFocus());
		await expect(queryPanel(canvas)).toBeNull();
	},
};

export const YieldsToSidePanel: Story = {
	name: "560px보다 좁고 오른쪽 패널이 열림 · 아래로 내리지 않고 숨긴다",
	args: { width: 559, sidePanelOpen: true },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		await expect(queryPanel(canvas)).toBeNull();
		await waitFor(() => expect(toggleOf(canvas)).toHaveAttribute("aria-pressed", "false"));
		await expect(slotBox(canvasElement, "split-preview-content").width).toBe(559);
		await userEvent.click(toggleOf(canvas));
		await expect(args.onOpenChange).toHaveBeenLastCalledWith(true, { roomy: false });
	},
};

export const BesideSidePanel: Story = {
	name: "560px이면 오른쪽 패널이 열려 있어도 나란히 선다",
	args: { width: 560, sidePanelOpen: true },
	play: async ({ canvas }) => {
		await expect(queryPanel(canvas)).toBeVisible();
	},
};

export const Tight: Story = {
	name: "560px보다 좁아도 패널이 없으면 나란히 선다",
	args: { width: 500 },
	play: async ({ canvas, canvasElement }) => {
		await expect(queryPanel(canvas)).toBeVisible();
		await expect(slotBox(canvasElement, "split-preview-panel").width).toBe(250);
	},
};

export const CompactToggle: Story = {
	name: "420px보다 좁으면 미리보기 버튼이 아이콘만으로 줄어 머리 한 줄 높이를 지킨다",
	args: { width: 308, sidePanelOpen: true },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const button = toggleOf(canvas);
		const actions = slotBox(canvasElement, "page-section-actions");
		await waitFor(() =>
			expect([button.getBoundingClientRect().width, button.getAttribute("aria-pressed")]).toEqual([32, "false"]),
		);
		await expect(actions.height).toBe(32);
		await userEvent.click(button);
		await expect(args.onOpenChange).toHaveBeenLastCalledWith(true, { roomy: false });
	},
};

export const Dark: Story = { name: "어두운 화면", globals: { theme: "dark" } };
