import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eye, PanelRight, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Button, Divider, Icon, StatusDot } from "../foundation.ts";
import { ToggleButton } from "./controls.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";

const meta = {
	title: "Editor/EditorTopbar",
	component: EditorTopbar,
	parameters: { layout: "fullscreen" },
	args: {
		onBack: fn(),
		title: "API 키 넣기",
		meta: <StatusDot status="changed" />,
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
	name: "기본",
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

export const TitleOnly: Story = {
	name: "제목만",
	args: { onBack: undefined, meta: undefined, actions: undefined },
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
			title="API 키 넣기"
			meta={<StatusDot status="draft" />}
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

/** 좁은 줄: 할 일 버튼이 자리를 다 가져가도 제목은 48px 아래로 줄지 않는다. */
export const Narrow: Story = {
	name: "좁은 줄 · 제목 지킴",
	args: { title: "API 키를 만들고 서버의 환경 변수에 넣는 방법" },
	decorators: [
		(Story) => (
			<div className="w-100">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, canvasElement }) => {
		const title = canvas.getByRole("heading", { name: "API 키를 만들고 서버의 환경 변수에 넣는 방법" });
		await expect(title.getBoundingClientRect().width).toBeGreaterThanOrEqual(48);
		const [start, actions] = clusters(canvasElement) as [HTMLElement, HTMLElement];
		const last = start.lastElementChild?.lastElementChild as HTMLElement;
		await expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(actions.getBoundingClientRect().left);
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

/** 본문 제목이 보이는 동안: 제목 없이 돌아가기와 상태만 선다. */
export const TitleHidden: Story = {
	name: "제목 숨김",
	args: { titleHidden: true },
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("heading")).toBeNull();
		await expect(canvas.getByRole("button", { name: "글 목록" })).toBeVisible();
		await expect(canvas.getByText("바뀜")).toBeVisible();
	},
};

/** 돌아가기 버튼만 남으면 사방 4px인 40px 정사각이다. */
export const BackOnly: Story = {
	name: "돌아가기만 · 40px 정사각",
	args: { title: undefined, meta: undefined, actions: undefined, floating: true },
	play: async ({ canvasElement }) => {
		const { width, height } = (clusters(canvasElement)[0] as HTMLElement).getBoundingClientRect();
		await expect([width, height]).toEqual([40, 40]);
	},
};
