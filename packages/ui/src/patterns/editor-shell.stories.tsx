import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";
import { Button, ScrollArea } from "../foundation.ts";
import { PARAGRAPHS } from "../stories/translation-demo.tsx";
import { DocumentCanvas } from "./document-canvas.tsx";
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

export const PanelStaysBeside: Story = {
	name: "좁아도 판 옆에 서는 패널",
	args: {
		sidePanelBeside: true,
		sidePanel: (
			<FloatingPanel width="sm" title="발행 이력">
				<span className="text-type-body">목록</span>
			</FloatingPanel>
		),
	},
	decorators: [
		(Story) => (
			<div className="flex h-160 w-200">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const main = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell-main"]');
		const panel = canvasElement.querySelector<HTMLElement>('[data-slot="editor-shell-side-panel"]');
		await expect(panel?.getBoundingClientRect().left).toBeGreaterThanOrEqual(main?.getBoundingClientRect().right ?? 0);
	},
};

/** 본문은 판 맨 위부터 서고, 스크롤하면 두 묶음이 캡슐로 떠오른다. 묶음 사이의 글은 그대로 눌린다. */
export const CornersOverCanvas: Story = {
	name: "본문 위에 뜨는 모서리 · 스크롤에 따라 바뀜",
	args: {
		children: (
			<>
				<EditorTopbar onBack={fn()} actions={<Button variant="brand">발행하기</Button>} />
				<ScrollArea corner="none">
					<DocumentCanvas title={<h1 className="text-ink text-type-prose-h1">API 키 넣기</h1>}>
						<div className="flex flex-col gap-4 text-ink text-type-body">
							{["첫째", "둘째", "셋째", "넷째", "다섯째"].flatMap((part) =>
								PARAGRAPHS.map((text) => (
									<p key={`${part}${text}`}>
										{part}: {text}
									</p>
								)),
							)}
						</div>
					</DocumentCanvas>
				</ScrollArea>
			</>
		),
	},
	play: async ({ canvasElement }) => {
		const slot = (name: string) => canvasElement.querySelector<HTMLElement>(`[data-slot="${name}"]`);
		const main = slot("editor-shell-main") as HTMLElement;
		const viewport = slot("scroll-area-viewport") as HTMLElement;
		const floating = () => slot("editor-topbar")?.hasAttribute("data-floating");
		await expect(viewport.getBoundingClientRect().top).toBe(main.getBoundingClientRect().top);
		await waitFor(() => expect(floating()).toBe(false));
		viewport.scrollTop = 200;
		await waitFor(() => expect(floating()).toBe(true));
		const { left, width, top } = main.getBoundingClientRect();
		const under = document.elementFromPoint(left + width / 2, top + 28);
		await expect(viewport.contains(under)).toBe(true);
		viewport.scrollTop = 0;
		await waitFor(() => expect(floating()).toBe(false));
	},
};
