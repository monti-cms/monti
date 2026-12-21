import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { EditorShell } from "./editor-shell.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { StatusBar } from "./status-bar.tsx";

const meta = {
	title: "Editor/EditorShell",
	component: EditorShell,
	parameters: { layout: "fullscreen" },
	args: {
		children: (
			<>
				<EditorTopbar onBack={fn()} backLabel="목록으로" />
				<div className="flex flex-1 items-center justify-center text-ink-soft text-type-body">본문</div>
			</>
		),
	},
	decorators: [
		(Story) => (
			<div className="flex h-160">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof EditorShell>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "판만 · 아래 8px 여백",
	play: async ({ canvasElement }) => {
		const shell = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell"]');
		const main = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell-main"]');
		await expect(getComputedStyle(shell as HTMLElement).paddingBottom).toBe("8px");
		await expect(main).toHaveAttribute("data-monti-surface", "block");
	},
};

export const WithPanelAndStatusBar: Story = {
	name: "글 설정 패널과 상태 줄",
	args: {
		sidePanel: (
			<FloatingPanel width="md" title="글 설정" closeLabel="닫기" onClose={fn()}>
				<span className="text-type-body">필드</span>
			</FloatingPanel>
		),
		statusBar: <StatusBar start={<span className="text-type-label">한국어</span>} />,
	},
	play: async ({ canvasElement, canvas }) => {
		const main = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell-main"]');
		const panel = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell-side-panel"]');
		await expect(canvas.getByText("한국어")).toBeVisible();
		// 넉넉한 폭에서는 패널이 판 옆에 서서 판을 민다.
		await expect(panel?.getBoundingClientRect().left).toBeGreaterThanOrEqual(main?.getBoundingClientRect().right ?? 0);
	},
};
