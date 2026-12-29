import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Copy, Eye, PanelRight, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Tooltip, TooltipProvider } from "../components/ui/tooltip.tsx";
import { Button, Divider, Icon } from "../foundation.ts";
import { ToggleButton } from "./controls.tsx";
import { EditorShell } from "./editor-shell.tsx";
import { EditorTopbar, EditorTopbarButton } from "./editor-topbar.tsx";

const meta = {
	title: "Editor/EditorTopbar",
	component: EditorTopbar,
	parameters: { layout: "fullscreen" },
	args: {
		onBack: fn(),
		actions: (
			<>
				<Button variant="quiet" size="sm">
					<Icon icon={Eye} />
					미리보기
				</Button>
				<Button variant="brand" size="sm">
					발행하기
				</Button>
				<Button variant="quiet" iconOnly aria-label="속성 패널 열기">
					<Icon icon={PanelRight} />
				</Button>
			</>
		),
	},
} satisfies Meta<typeof EditorTopbar>;
export default meta;

type Story = StoryObj<typeof meta>;

const bar = (root: HTMLElement) => root.querySelector('[data-slot="editor-topbar"]') as HTMLElement;
/** 좌상단 · 우상단 묶음. */
const clusters = (root: HTMLElement) =>
	["editor-topbar-start", "editor-topbar-actions"].map(
		(name) => root.querySelector(`[data-slot="${name}"]`) as HTMLElement,
	);

export const Default: Story = {
	name: "기본 · 돌아가기와 할 일 버튼",
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		// 맨 위에서는 바탕과 그림자 없이 평평하다.
		await expect(bar(canvasElement)).not.toHaveAttribute("data-floating");
		for (const cluster of clusters(canvasElement)) {
			await expect(cluster).not.toHaveAttribute("data-monti-surface");
			await expect(getComputedStyle(cluster).backgroundColor).toBe("rgba(0, 0, 0, 0)");
			await expect(getComputedStyle(cluster).boxShadow).toBe("none");
		}
		await userEvent.click(canvas.getByRole("button", { name: "글 목록" }));
		await expect(args.onBack).toHaveBeenCalledOnce();
	},
};

/** 초안 편집: 되돌리기 · 다시 실행은 저장 시각 바로 뒤, 할 일 버튼들보다 앞에 붙어 선다. 할 것이 없으면 흐려진다. */
function DraftTopbar() {
	const [step, setStep] = useState(1);
	const moves = [
		{ label: "되돌리기", icon: Undo2, to: step - 1, disabled: step === 0 },
		{ label: "다시 실행", icon: Redo2, to: step + 1, disabled: step === 1 },
	];
	return (
		<EditorTopbar
			onBack={() => {}}
			actions={
				<>
					<span className="me-1 text-ink-soft text-type-caption">저장됨</span>
					<div className="flex items-center">
						{moves.map(({ label, icon, to, disabled }) => (
							<Tooltip key={label} label={label}>
								<Button variant="quiet" iconOnly aria-label={label} disabled={disabled} onClick={() => setStep(to)}>
									<Icon icon={icon} />
								</Button>
							</Tooltip>
						))}
					</div>
					<Tooltip label="미리보기">
						<Button variant="quiet" iconOnly aria-label="미리보기">
							<Icon icon={Eye} />
						</Button>
					</Tooltip>
					<Tooltip label="글 설정">
						<Button variant="quiet" iconOnly aria-label="글 설정">
							<Icon icon={PanelRight} />
						</Button>
					</Tooltip>
					<Button variant="brand">발행하기</Button>
				</>
			}
		/>
	);
}

export const DraftUndoRedo: Story = {
	name: "초안 · 되돌리기와 다시 실행",
	render: () => <DraftTopbar />,
	play: async ({ canvas, userEvent }) => {
		const undo = canvas.getByRole("button", { name: "되돌리기" });
		const redo = canvas.getByRole("button", { name: "다시 실행" });
		await expect(undo).toBeEnabled();
		await expect(redo).toBeDisabled();
		await userEvent.click(undo);
		await expect(undo).toBeDisabled();
		await expect(redo).toBeEnabled();
	},
};

/** 어두운 화면에서도 켜진 단추가 캡슐과 다른 색이다: `selected`는 떠 있는 판과 같은 색이라 `fill-hover`로 선다. */
const floatingPlay: Story["play"] = async ({ canvas, canvasElement }) => {
	await expect(bar(canvasElement)).toHaveAttribute("data-floating");
	const [start, actions] = clusters(canvasElement) as [HTMLElement, HTMLElement];
	const face = getComputedStyle(actions).backgroundColor;
	for (const cluster of [start, actions]) {
		await expect(cluster).toHaveAttribute("data-monti-surface", "popover");
		await expect(cluster.getBoundingClientRect().height).toBe(40);
		await expect(getComputedStyle(cluster).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
		await expect(getComputedStyle(cluster).boxShadow).not.toBe("none");
	}
	const pressed = getComputedStyle(canvas.getByRole("button", { name: "글 설정" })).backgroundColor;
	await expect(["rgba(0, 0, 0, 0)", face]).not.toContain(pressed);
	const line = getComputedStyle(canvasElement.querySelector('[data-slot="divider"]') as HTMLElement).backgroundColor;
	await expect(line).not.toBe(face);
};

const FLOATING_ACTIONS = (
	<>
		<Button variant="quiet" iconOnly aria-label="되돌리기">
			<Icon icon={Undo2} />
		</Button>
		<Divider orientation="vertical" />
		<ToggleButton iconOnly pressed aria-label="글 설정">
			<Icon icon={PanelRight} />
		</ToggleButton>
		<Button variant="brand">발행하기</Button>
	</>
);

/** 본문을 스크롤한 동안: 두 묶음이 저마다 불투명한 캡슐로 떠오르고 가운데는 비어 있다. */
export const Floating: Story = {
	name: "떠 있는 캡슐 · 밝게",
	args: { floating: true, actions: FLOATING_ACTIONS },
	globals: { theme: "light" },
	play: floatingPlay,
};

export const FloatingDark: Story = {
	name: "떠 있는 캡슐 · 어둡게",
	args: { floating: true, actions: FLOATING_ACTIONS },
	globals: { theme: "dark" },
	play: floatingPlay,
};

/** 왼쪽 묶음은 32px 버튼에 사방 4px을 둔 40px 정사각이다. */
export const BackOnly: Story = {
	name: "돌아가기만 · 40px 정사각",
	args: { actions: undefined, floating: true },
	play: async ({ canvasElement }) => {
		const { width, height } = (clusters(canvasElement)[0] as HTMLElement).getBoundingClientRect();
		await expect([width, height]).toEqual([40, 40]);
	},
};

/** 돌아갈 곳이 없으면 왼쪽 묶음을 두지 않고, 할 일 버튼들은 그대로 오른쪽 끝에 선다. */
export const ActionsOnly: Story = {
	name: "오른쪽 단추만",
	args: { onBack: undefined },
	play: async ({ canvasElement }) => {
		const [start, actions] = clusters(canvasElement) as [HTMLElement | null, HTMLElement];
		await expect(start).toBeNull();
		await expect(bar(canvasElement).getBoundingClientRect().right - actions.getBoundingClientRect().right).toBe(8);
	},
};

function CopyTopbar() {
	const [copied, setCopied] = useState(false);
	return (
		<TooltipProvider delay={0}>
			<div data-testid="frame" className="flex h-40 w-300">
				<EditorShell>
					<EditorTopbar
						actions={
							<EditorTopbarButton
								icon={copied ? Check : Copy}
								label={copied ? "복사했어요" : "복사"}
								onClick={() => setCopied(true)}
							/>
						}
					/>
				</EditorShell>
			</div>
		</TooltipProvider>
	);
}

/** 판이 1024px보다 좁아지면 같은 버튼이 32px 아이콘 버튼이 되고, 이름은 툴팁으로 보인다. */
export const NarrowButton: Story = {
	name: "좁은 판의 아이콘 버튼",
	render: () => <CopyTopbar />,
	play: async ({ canvas, userEvent }) => {
		const frame = canvas.getByTestId("frame");
		const button = canvas.getByRole("button", { name: "복사" });
		button.focus();
		await expect(button).toHaveTextContent("복사");
		frame.style.width = "800px";
		await waitFor(() => expect(button.getBoundingClientRect().width).toBe(32));
		// 버튼을 바꿔 끼우지 않으므로 초점이 남는다.
		await expect(button).toHaveFocus();
		await expect(button).toHaveAccessibleName("복사");
		await userEvent.hover(button);
		await waitFor(() => expect(screen.getByText("복사")).toBeVisible());
		await userEvent.click(button);
		await waitFor(() => expect(screen.getByText("복사했어요")).toBeVisible());
		frame.style.width = "1200px";
		await waitFor(() => expect(button).toHaveTextContent("복사했어요"));
		await expect(button).toHaveFocus();
		// 이름이 글자로 보이면 툴팁은 닫힌다.
		await waitFor(() => expect(screen.getAllByText("복사했어요")).toEqual([button]));
	},
};
