import type { Meta, StoryObj } from "@storybook/react-vite";
import { Languages, Link2, PanelRight, Rows2, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { Button, Icon, ScrollArea, StatusDot, StatusLine, Textarea, Tooltip } from "../foundation.ts";
import { FreshSourcePane, MixedSourcePane, ProseFace } from "../stories/translation-demo.tsx";
import { ToggleButton } from "./controls.tsx";
import { DocumentCanvas } from "./document-canvas.tsx";
import { EditorShell } from "./editor-shell.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";
import { LocaleMenu, type LocaleMenuItem } from "./locale-menu.tsx";
import { ModeBar } from "./mode-bar.tsx";
import { SourceSplit } from "./source-split.tsx";
import { StatusBar, StatusBarButton } from "./status-bar.tsx";

const LOCALES: LocaleMenuItem[] = [
	{ code: "ko", name: "한국어", status: "published" },
	{ code: "en", name: "English", status: "draft", outdated: 2 },
	{ code: "ja", name: "日本語" },
];

/** 번역한 본문. 두 번째 문단에 커서가 있어, 원문 칸에서 이어진 블록에 옅은 면이 선다. */
const TRANSLATED = [
	"Monti needs an API key to call a model. Create the key in Settings › Connections.",
	"The key is shown only once. Put it in the server's environment variables right away and restart.",
	"If a key leaks, turn it off right away and create a new one.",
	"On a server many people share, name each key so you can tell who uses it.",
];
const ACTIVE = 1;

/** 번역 칸: 원문 칸과 같은 `DocumentCanvas`에 제목 칸과 본문이 선다. 커서가 있는 블록의 면은 글 뒤에 깔려 글이 원문 칸의 글과 같은 자리에 선다. 제목 칸은 값을 스스로 들고 있어, 새로 만들어지면 친 글이 사라진다. */
function TargetPane({ scroll = true }: { scroll?: boolean }) {
	return (
		<ScrollArea scroll={scroll}>
			<DocumentCanvas
				meta={<StatusLine status="draft" />}
				title={<Textarea variant="title" rows={1} defaultValue="Adding an API key" aria-label="제목" />}
			>
				<div className="flex flex-col gap-4 text-ink text-type-body">
					{TRANSLATED.map((text, index) => (
						<p key={text} className="relative isolate">
							{index === ACTIVE ? <ProseFace /> : null}
							{text}
						</p>
					))}
				</div>
			</DocumentCanvas>
		</ScrollArea>
	);
}

/** 편집 화면 틀 안의 SourceSplit과 번역 도구. 행 맞춤 · 닫기는 원문 칸 모서리의 원문 머리에, 닫힌 칸을 여는 단추는 상단 막대의 `글 설정` 앞에 선다. 도구는 부르는 쪽이 둔다. */
function Demo({
	initialOpen = true,
	initialAligned = false,
	source = <MixedSourcePane />,
	locale = "en",
	outdated = 2,
	unseen = 1,
	floatingBar,
	ratio,
	extraActions,
}: {
	initialOpen?: boolean;
	initialAligned?: boolean;
	source?: ReactNode | null;
	locale?: string;
	outdated?: number;
	unseen?: number;
	floatingBar?: ReactNode;
	/** 처음 원문 칸의 몫. */
	ratio?: number;
	/** 상단 막대 오른쪽 묶음 앞에 더 둘 것. */
	extraActions?: ReactNode;
}) {
	const [open, setOpen] = useState(initialOpen);
	const [aligned, setAligned] = useState(initialAligned);
	const shared = open && source != null && aligned;
	return (
		<div className="flex size-full bg-frame">
			<EditorShell
				statusBar={
					<StatusBar
						start={
							<>
								<LocaleMenu locales={LOCALES} value={locale} sourceLocale="ko" onValueChange={fn()} onAdd={fn()} />
								<StatusDot status="draft" />
							</>
						}
						plugins={
							outdated + unseen > 0 ? (
								<StatusBarButton
									label="확인할 일"
									badgeCount={outdated + unseen}
									badgeTone={outdated > 0 ? "warning" : "neutral"}
								/>
							) : undefined
						}
					/>
				}
			>
				<EditorTopbar
					onBack={fn()}
					actions={
						<>
							{extraActions}
							{source != null && !open ? (
								<Tooltip label="원문 · 한국어">
									<Button variant="quiet" iconOnly aria-label="원문 · 한국어" onClick={() => setOpen(true)}>
										<Icon icon={Languages} />
									</Button>
								</Tooltip>
							) : null}
							<ToggleButton iconOnly pressed={false} aria-label="글 설정">
								<Icon icon={PanelRight} />
							</ToggleButton>
						</>
					}
				/>
				<div className="flex min-h-0 flex-1">
					<SourceSplit
						open={open}
						aligned={aligned}
						defaultRatio={ratio}
						source={source}
						sourceHeader={
							<>
								<Tooltip label="행 맞춤">
									<ToggleButton
										size="sm"
										iconOnly
										pressed={aligned}
										aria-label="행 맞춤"
										onClick={() => setAligned(!aligned)}
									>
										<Icon icon={Rows2} size="sm" />
									</ToggleButton>
								</Tooltip>
								<Button variant="quiet" size="sm" iconOnly aria-label="원문 닫기" onClick={() => setOpen(false)}>
									<Icon icon={X} size="sm" />
								</Button>
							</>
						}
						floatingBar={floatingBar}
					>
						<TargetPane scroll={!shared} />
					</SourceSplit>
				</div>
			</EditorShell>
		</div>
	);
}

const meta = {
	title: "Translation/SourceSplit",
	tags: ["autodocs"],
	component: SourceSplit,
	parameters: { layout: "fullscreen" },
	args: { open: true, children: null },
	render: () => <Demo />,
	decorators: [
		(Story) => (
			<div className="flex h-152 w-240">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceSplit>;
export default meta;

type Story = StoryObj<typeof meta>;

const slot = (root: HTMLElement, name: string) => root.querySelector(`[data-slot="${name}"]`) as HTMLElement;

/** 원문 스크롤 칸이 판의 맨 위에서 시작하고, 원문 머리는 분할선 왼쪽 10px · 위 10px 모서리(세로 중심 y=28px로 상단 막대와 일치)에 뜬다. */
async function headerAtCorner(canvasElement: HTMLElement) {
	const top = slot(canvasElement, "source-split").getBoundingClientRect().top;
	const pane = slot(canvasElement, "source-split-source").getBoundingClientRect();
	const header = slot(canvasElement, "source-split-header").getBoundingClientRect();
	await expect([header.top - top, header.height]).toEqual([10, 36]);
	await expect(Math.round(pane.right - header.right)).toBe(10);
}

/** 두 칸과 경계선, 그 안의 스크롤 칸이 모두 판의 맨 위에서 시작하고, 원문 머리만 원문 칸 우상단 모서리에 뜬다. 스크롤하면 캡슐이 된다. */
export const Mixed: Story = {
	name: "열림 · 번역하던 글",
	render: () => (
		<Demo
			source={
				<>
					<MixedSourcePane />
					<FreshSourcePane />
				</>
			}
		/>
	),
	play: async ({ canvasElement }) => {
		const top = slot(canvasElement, "source-split").getBoundingClientRect().top;
		await expect(slot(canvasElement, "source-split-source").getBoundingClientRect().top).toBe(top);
		await expect(slot(canvasElement, "source-split-target").getBoundingClientRect().top).toBe(top);
		await expect(slot(canvasElement, "source-split-divider").getBoundingClientRect().top).toBe(top);
		const viewport = slot(slot(canvasElement, "source-split-source"), "scroll-area-viewport");
		await expect(viewport.getBoundingClientRect().top).toBe(top);
		await headerAtCorner(canvasElement);
		await expect(slot(canvasElement, "source-split-header")).not.toHaveAttribute("data-floating");
		viewport.scrollTop = 40;
		await waitFor(() => expect(slot(canvasElement, "source-split-header")).toHaveAttribute("data-floating"));
		await headerAtCorner(canvasElement);
		viewport.scrollTop = 0;
		await waitFor(() => expect(slot(canvasElement, "source-split-header")).not.toHaveAttribute("data-floating"));
	},
};

export const Fresh: Story = {
	name: "열림 · 방금 더한 언어",
	render: () => <Demo source={<FreshSourcePane />} outdated={0} unseen={5} />,
};

/** 원문 언어는 번역 칸의 상태 줄과 같은 높이에, 두 칸의 제목도 같은 높이에 선다. 모서리에는 단추만 남는다. */
async function titlesLevel(canvasElement: HTMLElement) {
	const panes = ["source-split-source", "source-split-target"].map((name) => slot(canvasElement, name));
	const tops = (selector: string) =>
		panes.map((pane) => (pane.querySelector(selector) as HTMLElement).getBoundingClientRect().top);
	const [sourceMeta, targetMeta] = tops('[data-slot="document-canvas-meta"]');
	await expect(sourceMeta).toBe(targetMeta);
	const [sourceTitle, targetTitle] = tops("h1, textarea");
	await expect(sourceTitle).toBe(targetTitle);
	await expect(slot(panes[0] as HTMLElement, "document-canvas-meta")).toHaveTextContent("원문 · 한국어");
	await expect(slot(canvasElement, "source-split-header").textContent).toBe("");
}

export const TitlesLevel: Story = {
	name: "두 칸의 제목 높이 · 밝게",
	globals: { theme: "light" },
	play: async ({ canvasElement }) => titlesLevel(canvasElement),
};

export const TitlesLevelAligned: Story = {
	name: "행 맞춤 · 두 칸의 제목 높이 · 어둡게",
	globals: { theme: "dark" },
	render: () => <Demo initialAligned />,
	play: async ({ canvasElement }) => titlesLevel(canvasElement),
};

/** 좁은 칸에서 번역 글은 좌우 56px로 칸 가운데에 서고, 원문 글은 왼쪽에 상태 · 단추 자리(96px)를 비운다. */
export const Gutters: Story = {
	name: "두 칸의 여백 · 번역은 가운데, 원문은 상태 자리",
	play: async ({ canvasElement }) => {
		const gutters = (name: string) => {
			const pane = slot(canvasElement, name);
			const title = (pane.querySelector('[data-slot="document-canvas-title"]') as HTMLElement).getBoundingClientRect();
			const box = pane.getBoundingClientRect();
			return [title.left - box.left, box.right - title.right];
		};
		await expect(gutters("source-split-target")).toEqual([56, 56]);
		await expect(gutters("source-split-source")).toEqual([96, 32]);
	},
};

/** 원문 칸은 번역 칸과 같은 `block` 바탕에 서고, 두 칸은 쉴 때 1px `line` 경계선으로만 나뉜다. */
export const SourcePane: Story = {
	name: "원문 칸 바탕 · 경계선",
	play: async ({ canvas, canvasElement }) => {
		const aside = slot(canvasElement, "source-split-source");
		await expect(aside).not.toHaveAttribute("data-monti-surface");
		await expect(getComputedStyle(aside).backgroundColor).toBe("rgba(0, 0, 0, 0)");
		const surface = slot(canvasElement, "source-split-target").closest("[data-monti-surface]");
		await expect(aside.closest("[data-monti-surface]")).toBe(surface);
		await expect(surface).toHaveAttribute("data-monti-surface", "block");
		const probe = document.createElement("div");
		probe.className = "bg-line";
		canvasElement.append(probe);
		const line = getComputedStyle(probe).backgroundColor;
		probe.remove();
		const divider = canvas.getByRole("separator", { name: "원문 칸 너비 조절" });
		await expect(getComputedStyle(divider, "::before").backgroundColor).toBe(line);
	},
};

/** 원문 칸의 스크롤 막대는 경계선에서 5px 떨어져 서고, 경계 손잡이(선 양옆 4px)와 겹치지 않는다. */
export const ScrollbarClearsDivider: Story = {
	name: "스크롤 막대 · 경계와 겹치지 않음",
	render: () => (
		<Demo
			source={
				<>
					<MixedSourcePane />
					<FreshSourcePane />
				</>
			}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		const aside = slot(canvasElement, "source-split-source");
		const thumb = () => aside.querySelector('[data-slot="scroll-area-thumb"]')?.getBoundingClientRect();
		const divider = canvas.getByRole("separator", { name: "원문 칸 너비 조절" }).getBoundingClientRect();
		await expect(divider.width).toBe(8);
		await waitFor(() => expect(thumb()?.width).toBe(4));
		await expect(Math.round(aside.getBoundingClientRect().right - (thumb()?.right ?? 0))).toBe(5);
		await expect(thumb()?.right).toBeLessThan(divider.left);
	},
};

export const Closed: Story = {
	name: "닫힘",
	render: () => <Demo initialOpen={false} />,
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "원문 · 한국어" })).toBeVisible();
		await expect(canvas.queryByRole("complementary", { name: "원문" })).toBeNull();
		await expect(canvas.queryByRole("button", { name: "행 맞춤" })).toBeNull();
		await expect(canvas.queryByRole("separator")).toBeNull();
	},
};

/** 원문 언어로 볼 때는 `source`가 없어 열어도 원문 칸이 서지 않는다. */
export const SourceLocale: Story = {
	name: "원문 언어로 볼 때",
	render: () => <Demo source={null} locale="ko" outdated={0} unseen={0} />,
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("complementary", { name: "원문" })).toBeNull();
		await expect(canvas.queryByRole("separator")).toBeNull();
	},
};

/** 잇는 중 안내는 두 칸을 밀지 않고 판 아래 가운데에 뜬다. */
export const LinkingBar: Story = {
	name: "잇는 중 · 아래 가운데 막대",
	render: () => (
		<Demo
			floatingBar={
				<ModeBar icon={Link2} shortcut="Esc" onCancel={fn()}>
					연결할 번역 블록을 클릭하세요
				</ModeBar>
			}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		const status = canvas.getByRole("status");
		await expect(status).toHaveTextContent("연결할 번역 블록을 클릭하세요");
		const body = slot(canvasElement, "source-split-body");
		const split = slot(canvasElement, "source-split");
		const bar = slot(canvasElement, "mode-bar");
		// 두 칸은 판의 맨 위에서 시작하고, 막대는 판 바닥에서 16px 위 가운데에 뜬다.
		await expect(body.getBoundingClientRect().top).toBe(split.getBoundingClientRect().top);
		// 막대는 8px 아래에서 떠오르며 나타난다(150ms).
		await waitFor(() => expect(split.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom).toBe(16));
		const center = (rect: DOMRect) => rect.left + rect.width / 2;
		await expect(
			Math.abs(center(bar.getBoundingClientRect()) - center(split.getBoundingClientRect())),
		).toBeLessThanOrEqual(1);
		await expect(canvas.getByRole("button", { name: "취소 Esc" })).toBeVisible();
	},
};

export const Narrow: Story = {
	name: "좁은 판 (644px)",
	decorators: [
		(Story) => (
			<div className="flex h-152 w-161">
				<Story />
			</div>
		),
	],
};

/** 원문 칸을 닫았다 열어도 번역 칸은 새로 만들어지지 않는다: 같은 입력칸에 친 글이 남는다. */
export const KeepsEditor: Story = {
	name: "여닫아도 번역 칸 유지",
	play: async ({ canvas, userEvent }) => {
		const title = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(title, " today");
		await userEvent.click(canvas.getByRole("button", { name: "원문 닫기" }));
		await expect(canvas.queryByRole("complementary", { name: "원문" })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "원문 · 한국어" }));
		await expect(canvas.getByRole("complementary", { name: "원문" })).toBeVisible();
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
		await expect(title).toHaveValue("Adding an API key today");
	},
};

/** 경계 손잡이: ←→로 16px씩 옮기고, 두 번 누르면 반으로 돌아온다. 800px 판에서는 두 칸 모두 240px을 지켜 30~70%다. */
export const Resize: Story = {
	name: "칸 경계 옮기기",
	render: () => (
		<div data-monti-surface="block" className="flex h-140 w-200 bg-block">
			<SourceSplit open source={<MixedSourcePane />}>
				<TargetPane />
			</SourceSplit>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const divider = canvas.getByRole("separator", { name: "원문 칸 너비 조절" });
		await expect(divider).toHaveAttribute("aria-valuenow", "50");
		// 판의 폭을 잰 뒤에야 240px 한계가 선다.
		await waitFor(() => expect(divider).toHaveAttribute("aria-valuemin", "30"));
		await expect(divider).toHaveAttribute("aria-valuemax", "70");
		divider.focus();
		await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
		await expect(divider).toHaveAttribute("aria-valuenow", "56");
		await userEvent.keyboard("{ArrowLeft}");
		await expect(divider).toHaveAttribute("aria-valuenow", "54");
		await userEvent.keyboard("{End}");
		await expect(divider).toHaveAttribute("aria-valuenow", "70");
		await userEvent.dblClick(divider);
		await expect(divider).toHaveAttribute("aria-valuenow", "50");
	},
};

/** 행 맞춤을 껐다 켜도 번역 칸은 새로 만들어지지 않는다: 같은 입력칸에 친 글이 남는다. */
export const AlignedToggle: Story = {
	name: "행 맞춤 토글 · 번역 칸 유지",
	render: () => <Demo initialAligned />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		const title = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(title, " synced");
		// 함께 스크롤할 때도 원문 칸 바탕이 번역 칸 끝까지 이어진다.
		const aside = slot(canvasElement, "source-split-source");
		const target = slot(canvasElement, "source-split-target");
		await expect(aside.getBoundingClientRect().height).toBeGreaterThanOrEqual(target.getBoundingClientRect().height);
		const toggle = canvas.getByRole("button", { name: "행 맞춤" });
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
		await expect(title).toHaveValue("Adding an API key synced");
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
	},
};

/** 두 칸이 함께 스크롤해도 원문 머리는 원문 칸 모서리에 남아, 언제든 행 맞춤을 끄거나 원문 칸을 닫을 수 있다. */
export const AlignedHeaderStays: Story = {
	name: "행 맞춤 · 스크롤해도 원문 머리가 모서리에 남음",
	render: () => (
		<Demo
			initialAligned
			source={
				<>
					<MixedSourcePane />
					<FreshSourcePane />
				</>
			}
		/>
	),
	play: async ({ canvasElement }) => {
		const split = slot(canvasElement, "source-split");
		const viewport = slot(split, "scroll-area-viewport");
		await expect(slot(split, "source-split-source").getBoundingClientRect().top).toBe(
			split.getBoundingClientRect().top,
		);
		await expect(viewport.getBoundingClientRect().top).toBe(split.getBoundingClientRect().top);
		await expect(slot(split, "source-split-header")).not.toHaveAttribute("data-floating");
		viewport.scrollTop = 200;
		await waitFor(() => expect(slot(split, "source-split-header")).toHaveAttribute("data-floating"));
		await headerAtCorner(canvasElement);
	},
};

/** `EditorShell` 밖에 따로 세워도 원문 칸을 스크롤하면 원문 머리가 캡슐로 떠오른다. */
export const HeaderOnItsOwn: Story = {
	name: "틀 밖 · 원문 머리가 스스로 떠오름",
	render: () => (
		<div data-monti-surface="block" className="flex h-80 w-200 bg-block">
			<SourceSplit
				open
				source={<MixedSourcePane />}
				sourceHeader={
					<Button variant="quiet" size="sm" iconOnly aria-label="원문 닫기">
						<Icon icon={X} size="sm" />
					</Button>
				}
			>
				<TargetPane />
			</SourceSplit>
		</div>
	),
	play: async ({ canvasElement }) => {
		const header = slot(canvasElement, "source-split-header");
		await headerAtCorner(canvasElement);
		await expect(header).not.toHaveAttribute("data-floating");
		slot(slot(canvasElement, "source-split-source"), "scroll-area-viewport").scrollTop = 40;
		await waitFor(() => expect(header).toHaveAttribute("data-floating"));
	},
};

const box = (root: HTMLElement, name: string) => slot(root, name).getBoundingClientRect();

/** 원문 칸이 가장 좁으면(240px) 원문 머리가 돌아가기 버튼과 겹치지 않는다. */
export const NarrowSourceCorners: Story = {
	name: "가장 좁은 원문 칸 · 모서리끼리 겹치지 않음",
	render: () => <Demo ratio={0} />,
	decorators: [
		(Story) => (
			<div className="flex h-80 w-240">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, canvasElement, userEvent }) => {
		const divider = canvas.getByRole("separator", { name: "원문 칸 너비 조절" });
		/** 돌아가기 버튼은 40px 정사각을 지키고, 원문 머리와 떨어져 있다. */
		const apart = () =>
			waitFor(() => {
				const start = box(canvasElement, "editor-topbar-start");
				expect([start.width, start.height]).toEqual([40, 40]);
				expect(box(canvasElement, "source-split-header").left - start.right).toBeGreaterThanOrEqual(7);
			});
		await waitFor(() => expect(Math.round(box(canvasElement, "source-split-source").width)).toBe(240));
		slot(slot(canvasElement, "source-split-target"), "scroll-area-viewport").scrollTop = 1000;
		await waitFor(() => expect(slot(canvasElement, "editor-topbar")).toHaveAttribute("data-floating"));
		await apart();
		await headerAtCorner(canvasElement);
		// 넓혔다 다시 좁혀도 같다.
		divider.focus();
		await userEvent.keyboard("{End}");
		await waitFor(() => expect(box(canvasElement, "source-split-source").width).toBeGreaterThan(600));
		await userEvent.keyboard("{Home}");
		await waitFor(() => expect(Math.round(box(canvasElement, "source-split-source").width)).toBe(240));
		await apart();
	},
};

/** 번역 칸이 좁아 오른쪽 묶음이 원문 칸 위까지 오면, 원문 머리가 그 왼쪽으로 비켜 선다. */
export const NarrowTargetCorners: Story = {
	name: "가장 좁은 번역 칸 · 모서리끼리 겹치지 않음",
	render: () => (
		<Demo
			ratio={1}
			extraActions={
				<>
					<Button variant="secondary">이 버전으로 되돌리기</Button>
					<Button variant="quiet">초안으로 돌아가기</Button>
				</>
			}
		/>
	),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(Math.round(box(canvasElement, "source-split-target").width)).toBe(240));
		await waitFor(() =>
			expect(
				box(canvasElement, "editor-topbar-actions").left - box(canvasElement, "source-split-header").right,
			).toBeGreaterThanOrEqual(7),
		);
	},
};
