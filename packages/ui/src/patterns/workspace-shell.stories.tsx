import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import {
	Button,
	ContextMenu,
	ContextMenuItem,
	Menu,
	MenuItem,
	type MenuProps,
	ScrollArea,
	Select,
} from "../foundation.ts";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { Anchored, type AnchoredProps } from "./anchored.tsx";
import { CommandList, CommandListGroup, CommandListItem } from "./command-list.tsx";
import { Dialog } from "./dialog.tsx";
import { EditorShell } from "./editor-shell.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { PageShell, WorkspaceShell } from "./page-shell.tsx";
import { Sidebar } from "./sidebar.tsx";
import { TableAddStrip } from "./table-grips.tsx";

// 화면과 떠 있는 판의 쌓임. 누르기는 그 자리에 실제로 있는 요소(`elementFromPoint`)에 보내, 막이 화면을 덮는지까지 본다.

const onOpen = fn();

const meta = {
	title: "Components/Layout/WorkspaceShell",
	component: WorkspaceShell,
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		onOpen.mockClear();
	},
} satisfies Meta<typeof WorkspaceShell>;
export default meta;

type Story = StoryObj<typeof meta>;

/** `element`가 보이는 자리를 짚었을 때 실제로 눌리는 요소. */
function hitAt(element: Element): Element {
	const { left, top, width, height } = element.getBoundingClientRect();
	return document.elementFromPoint(left + width / 2, top + height / 2) ?? document.body;
}

/** 사람처럼 자리를 짚어 누른다. */
async function pressAt(element: Element, keys: "[MouseLeft]" | "[MouseRight]" = "[MouseLeft]") {
	const { left, top, width, height } = element.getBoundingClientRect();
	const coords = { clientX: left + width / 2, clientY: top + height / 2 };
	await userEvent.pointer({ target: hitAt(element), coords, keys });
}

const menuClosed = () => waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

function SortMenu(props: Partial<MenuProps>) {
	return (
		<Menu trigger={<Button>정렬</Button>} {...props}>
			<MenuItem>최신순</MenuItem>
			<MenuItem>이름순</MenuItem>
		</Menu>
	);
}

function Folder({ name }: { name: string }) {
	return (
		<ContextMenu trigger={<Button onClick={() => onOpen(name)}>{name}</Button>}>
			<ContextMenuItem>{name} 이름 바꾸기</ContextMenuItem>
		</ContextMenu>
	);
}

export const MenusOverPage: Story = {
	name: "회귀: 메뉴를 연 채 화면을 누르면 메뉴만 닫히고 아래가 눌리지 않는다",
	args: {
		children: (
			<PageShell>
				<div className="flex items-start justify-between pt-4">
					<div className="flex flex-col items-start gap-16">
						<Folder name="가이드" />
						<Folder name="소식" />
					</div>
					<SortMenu align="end" />
				</div>
			</PageShell>
		),
	},
	play: async ({ canvas }) => {
		const guide = canvas.getByRole("button", { name: "가이드" });
		const news = canvas.getByRole("button", { name: "소식" });
		await userEvent.click(canvas.getByRole("button", { name: "정렬" }));
		const menu = await screen.findByRole("menu");
		await waitFor(() => expect(menu).toContainElement(hitAt(menu) as HTMLElement));
		await pressAt(news);
		await menuClosed();

		await pressAt(guide, "[MouseRight]");
		await screen.findByRole("menuitem", { name: "가이드 이름 바꾸기" });
		await pressAt(news);
		await menuClosed();
		await expect(onOpen).not.toHaveBeenCalled();

		// 닫힌 뒤에는 막이 남지 않는다.
		await pressAt(news);
		await expect(onOpen).toHaveBeenCalledWith("소식");
	},
};

export const MenusInDialog: Story = {
	name: "회귀: 대화상자 안 메뉴 · 선택 목록은 대화상자 위에 서고, 바깥을 누르면 그것만 닫힌다",
	args: {
		children: (
			<PageShell>
				<Dialog
					defaultOpen
					title="미디어 고르기"
					headerActions={
						<>
							<SortMenu align="end" />
							<Select
								size="sm"
								aria-label="종류"
								defaultValue="all"
								options={["all", "image"].map((value) => ({ value, label: value }))}
							/>
						</>
					}
					actions={<Button onClick={() => onOpen("선택")}>선택</Button>}
				>
					<div className="h-60" />
				</Dialog>
			</PageShell>
		),
	},
	play: async () => {
		const dialog = await screen.findByRole("dialog");
		const choose = screen.getByRole("button", { name: "선택" });
		await waitFor(() => expect(hitAt(choose)).toBe(choose));

		await userEvent.click(screen.getByRole("button", { name: "정렬" }));
		const menu = await screen.findByRole("menu");
		await waitFor(() => expect(menu).toContainElement(hitAt(menu) as HTMLElement));
		await pressAt(choose);
		await menuClosed();

		await userEvent.click(screen.getByRole("combobox", { name: "종류" }));
		const list = await screen.findByRole("listbox");
		await waitFor(() => expect(list).toContainElement(hitAt(list) as HTMLElement));
		await pressAt(choose);
		await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
		await expect(onOpen).not.toHaveBeenCalled();
		await expect(dialog).toBeVisible();
	},
};

/** 창보다 훨씬 긴 글과, 그 글 전체에 걸친 더하기 띠. */
function LongDocument() {
	const [box, setBox] = useState<HTMLElement | null>(null);
	const [shown, setShown] = useState(true);
	return (
		<div className="flex h-full flex-col p-10">
			<Button onClick={() => setShown(!shown)}>띠 켜고 끄기</Button>
			<ScrollArea>
				<div className="px-10 py-4">
					<div ref={setBox} className="h-500 rounded-block border border-line" />
				</div>
				<Anchored
					anchor={
						shown && box
							? {
									context: box,
									spot: () => {
										const { right, top, height } = box.getBoundingClientRect();
										return { left: right + 4, top, width: 16, height };
									},
								}
							: null
					}
					place="over-box"
				>
					<TableAddStrip along="column" label="열 추가" onClick={() => onOpen("열 추가")} />
				</Anchored>
			</ScrollArea>
		</div>
	);
}

export const LongTool: Story = {
	name: "회귀: 글만큼 긴 띠가 문서를 늘리지 않고, 스크롤해도 같은 순간에 글을 따라간다",
	args: { children: <LongDocument /> },
	play: async ({ canvas }) => {
		const strip = await canvas.findByRole("button", { name: "열 추가" });
		const scroller = strip.closest('[data-slot="scroll-area-viewport"]') as HTMLElement;
		await waitFor(() => expect(strip.getBoundingClientRect().height).toBeGreaterThan(window.innerHeight));
		await expect(document.documentElement.scrollHeight).toBe(window.innerHeight);
		const from = strip.getBoundingClientRect().top;
		const length = scroller.scrollHeight;
		scroller.scrollTop = 480;
		await expect([strip.getBoundingClientRect().top, scroller.scrollHeight]).toEqual([from - 480, length]);
	},
};

export const ToolFirstFrame: Story = {
	name: "회귀: 띠가 처음 보이는 순간부터 제자리에 선다",
	args: { children: <LongDocument /> },
	play: async ({ canvas, canvasElement }) => {
		const toggle = canvas.getByRole("button", { name: "띠 켜고 끄기" });
		const placed = (await canvas.findByRole("button", { name: "열 추가" })).getBoundingClientRect().left;
		await userEvent.click(toggle);
		await waitFor(() => expect(canvas.queryByRole("button", { name: "열 추가" })).toBeNull());

		// 보이게 된 뒤 자리가 바뀔 때마다 적는다. 한 프레임만 엉뚱한 곳에 서도 남는다.
		const seen = new Set<number>();
		const layer = canvasElement.querySelector('[data-slot="scroll-area-layer"]') as HTMLElement;
		const watch = new MutationObserver(() => {
			const tool = layer.querySelector<HTMLElement>('[data-slot="anchored"]');
			if (tool && getComputedStyle(tool).opacity !== "0") seen.add(tool.getBoundingClientRect().left);
		});
		watch.observe(layer, { childList: true, subtree: true, attributes: true });
		await userEvent.click(toggle);
		await canvas.findByRole("button", { name: "열 추가" });
		await waitFor(() => expect(seen.size).toBeGreaterThan(0));
		await new Promise((done) => setTimeout(done, 100));
		watch.disconnect();
		await expect([...seen]).toEqual([placed]);
	},
};

/** 떠 있는 칸(`workspace-floating`)과 그 안 창의 높이. */
function floatingHeights(canvasElement: HTMLElement) {
	const slot = canvasElement.querySelector('[data-slot="workspace-floating"]') as HTMLElement;
	const panel = slot.querySelector('[data-slot="floating-panel"]') as HTMLElement;
	return { slot: slot.getBoundingClientRect(), panel: panel.getBoundingClientRect() };
}

export const ShortPopup: Story = {
	name: "회귀: 짧은 팝업은 내용 높이로 서고 상태 줄 바로 위 바닥에 붙는다",
	args: {
		children: <PageShell>{null}</PageShell>,
		floatingPanel: (
			<FloatingPanel surface="floating" height="auto" title="배포" onClose={fn()}>
				<p className="m-0 text-type-body">마지막 배포 · 3분 전</p>
			</FloatingPanel>
		),
	},
	play: async ({ canvasElement }) => {
		const { slot, panel } = floatingHeights(canvasElement);
		await expect(panel.height).toBeLessThan(200);
		await expect(panel.bottom).toBe(slot.bottom);
	},
};

export const LongPopup: Story = {
	name: "회귀: 긴 팝업은 칸 높이에서 멈추고 본문이 제 안에서 스크롤한다",
	args: {
		children: <PageShell>{null}</PageShell>,
		floatingPanel: (
			<FloatingPanel surface="floating" height="auto" title="배포" onClose={fn()}>
				{Array.from({ length: 60 }, (_, index) => `배포 기록 ${index + 1}`).map((line) => (
					<p key={line} className="m-0 text-type-body">
						{line}
					</p>
				))}
			</FloatingPanel>
		),
	},
	play: async ({ canvasElement }) => {
		const { slot, panel } = floatingHeights(canvasElement);
		await expect(panel.height).toBe(slot.height);
		const viewport = canvasElement.querySelector(
			'[data-slot="workspace-floating"] [data-slot="scroll-area-viewport"]',
		) as HTMLElement;
		await expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
	},
};

export const MontiWindow: Story = {
	name: "회귀: Monti 창은 내용과 상관없이 칸 높이를 다 채운다",
	args: {
		children: <PageShell>{null}</PageShell>,
		floatingPanel: <AiChatPanel empty onClose={fn()} />,
	},
	play: async ({ canvasElement }) => {
		const { slot, panel } = floatingHeights(canvasElement);
		await expect(panel.height).toBe(slot.height);
	},
};

export const FloatingOverSidePanel: Story = {
	name: "회귀: 뜨는 창은 오른쪽 패널이 열려 있어도 같은 자리에서 그 위에 뜨고, 좁아도 사이드바를 덮지 않는다",
	args: {
		sidebar: <Sidebar siteName="Monti">{null}</Sidebar>,
		children: (
			<PageShell
				sidePanel={
					<FloatingPanel title="상세" onClose={fn()}>
						{null}
					</FloatingPanel>
				}
			>
				{null}
			</PageShell>
		),
		floatingPanel: <AiChatPanel empty onClose={fn()} />,
	},
	play: async ({ canvasElement }) => {
		const box = (slot: string) =>
			(canvasElement.querySelector(`[data-slot="${slot}"]`) as HTMLElement).getBoundingClientRect();
		const shell = canvasElement.querySelector('[data-slot="workspace-shell"]') as HTMLElement;
		shell.style.width = "1008px";
		await expect(box("workspace-main").width).toBe(768);
		await expect(box("workspace-main").right - box("workspace-floating").right).toBe(20);
		await expect(box("workspace-floating").left).toBeGreaterThanOrEqual(box("sidebar").right);
	},
};

/** 오른쪽 아래 창 밑에 놓인 글자와 그 글자에 붙는 판. */
function MenuAtEnd({ onSelect, ...props }: Pick<AnchoredProps, "overPanels"> & { onSelect?: () => void }) {
	const [word, setWord] = useState<HTMLElement | null>(null);
	return (
		<PageShell>
			<div className="flex justify-end pe-20 pt-60">
				<span ref={setWord}>글자</span>
			</div>
			<Anchored anchor={word} place="below-start" {...props}>
				<CommandList label="블록 넣기">
					<CommandListGroup heading="기본">
						<CommandListItem label="문단" active onSelect={() => onSelect?.()} onHover={fn()} />
					</CommandListGroup>
				</CommandList>
			</Anchored>
		</PageShell>
	);
}

/** 고르면 대화상자를 여는 슬래시 메뉴. */
function MenuWithDialog() {
	const [open, setOpen] = useState(false);
	return (
		<>
			<MenuAtEnd overPanels onSelect={() => setOpen(true)} />
			<Dialog open={open} onOpenChange={setOpen} title="미디어 고르기">
				{null}
			</Dialog>
		</>
	);
}

const overlapped = {
	floatingPanel: (
		<FloatingPanel surface="floating" title="자료" onClose={fn()}>
			{null}
		</FloatingPanel>
	),
};

/** 뜬 창과 겹친 자리에 선 항목. 겹치지 않으면 쌓임을 시험하지 못한다. */
async function findOverlapped(canvasElement: HTMLElement) {
	const option = await screen.findByRole("option", { name: "문단" });
	const panel = canvasElement.querySelector('[data-slot="workspace-floating"]') as HTMLElement;
	await waitFor(() => expect(option).toBeVisible());
	const [at, over] = [option.getBoundingClientRect(), panel.getBoundingClientRect()];
	const [x, y] = [at.left + at.width / 2, at.top + at.height / 2];
	await expect([x > over.left, x < over.right, y > over.top, y < over.bottom]).toEqual([true, true, true, true]);
	return { option, panel };
}

export const CommandMenuOverPanel: Story = {
	name: "회귀: 슬래시 메뉴는 오른쪽 아래에 뜬 창과 겹쳐도 그 위에 서서 눌리고, 대화상자보다는 아래다",
	args: {
		...overlapped,
		children: <MenuWithDialog />,
	},
	play: async ({ canvasElement }) => {
		const { option } = await findOverlapped(canvasElement);
		await pressAt(option);
		await screen.findByRole("dialog");
		await expect(option.contains(hitAt(option))).toBe(false);
	},
};

export const ToolUnderPanel: Story = {
	name: "회귀: 글에 머무는 도구(서식 막대 · 링크 카드)는 오른쪽 아래에 뜬 창 아래에 선다",
	args: { ...overlapped, children: <MenuAtEnd /> },
	play: async ({ canvasElement }) => {
		const { option, panel } = await findOverlapped(canvasElement);
		await expect(panel.contains(hitAt(option))).toBe(true);
	},
};

/** 사이드바의 글 끝에서 흰 판까지의 거리는 사이드바의 오른쪽 여백(12px)뿐이다. 목록 틀과 편집기 틀이 같다. */
export const SidebarGutter: Story = {
	name: "회귀: 사이드바 옆의 판은 왼쪽 여백을 겹쳐 두지 않고, 사이드바가 없으면 좌우 8px을 둔다",
	args: { children: null },
	render: () => (
		<>
			{["with", "without"].map((name) => (
				<div key={name} data-testid={name}>
					<WorkspaceShell sidebar={name === "with" ? <Sidebar siteName="Monti">{null}</Sidebar> : undefined}>
						<PageShell>{null}</PageShell>
						<EditorShell>{null}</EditorShell>
					</WorkspaceShell>
				</div>
			))}
		</>
	),
	play: async ({ canvas }) => {
		const gaps = (testId: string) => {
			const root = canvas.getByTestId(testId);
			const main = (root.querySelector('[data-slot="workspace-main"]') as HTMLElement).getBoundingClientRect();
			return ["page-shell-main", "editor-shell-main"].map((name) => {
				const box = (root.querySelector(`[data-slot="${name}"]`) as HTMLElement).getBoundingClientRect();
				return [box.left - main.left, main.right - box.right];
			});
		};
		await expect(gaps("with")).toEqual([
			[0, 8],
			[0, 8],
		]);
		await expect(gaps("without")).toEqual([
			[8, 8],
			[8, 8],
		]);
	},
};
