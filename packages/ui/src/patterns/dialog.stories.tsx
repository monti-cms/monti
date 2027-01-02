import type { Meta, StoryObj } from "@storybook/react-vite";
import { Archive, BookmarkPlus, ChevronLeft, ChevronRight, Folder, FolderUp, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Button, Chip, Icon, Input, Radio, RadioGroup, Textarea } from "../foundation.ts";
import { OverlayHostProvider } from "../lib/overlay-host.tsx";
import { focusRing } from "../lib/utils.ts";
import { Anchored } from "./anchored.tsx";
import { Banner } from "./banner.tsx";
import { ToggleButton } from "./controls.tsx";
import { DetailItem, DetailList, SectionStack, StackSection } from "./detail-list.tsx";
import { Dialog, type DialogProps, markDialogEscapeHandled } from "./dialog.tsx";
import { EmptyState } from "./empty-state.tsx";
import { LoadMore } from "./load-more.tsx";
import { HeaderCrumbButton } from "./page-shell.tsx";
import { SearchInput } from "./search-input.tsx";

const meta = {
	title: "Components/Overlays/Dialog",
	component: Dialog,
	// 열린 대화상자가 문서 쪽 전체를 덮지 않게 이야기마다 제 틀에 그린다.
	parameters: { docs: { story: { inline: false, iframeHeight: 360 } } },
	args: {
		defaultOpen: true,
		title: "폴더 이름 바꾸기",
		description: "새 이름은 이 폴더의 모든 글에 바로 쓰여요.",
		actions: (
			<>
				<Button variant="quiet">취소</Button>
				<Button variant="primary">바꾸기</Button>
			</>
		),
	},
} satisfies Meta<DialogProps>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async () => {
		await waitFor(() => expect(screen.getByRole("dialog", { name: "폴더 이름 바꾸기" })).toBeVisible());
	},
};

export const WithContent: Story = {
	name: "입력칸과 함께",
	args: { description: undefined, children: <Input aria-label="폴더 이름" defaultValue="안내" /> },
};

export const WithFooterStart: Story = {
	name: "버튼 줄 왼쪽의 상태 글",
	args: {
		title: "API 키 수정",
		description: undefined,
		children: <Input aria-label="비밀 키" />,
		footerStart: <output className="flex items-center gap-1 text-ink-soft text-type-caption">연결을 확인했어요</output>,
		actions: (
			<>
				<Button variant="quiet">취소</Button>
				<Button variant="secondary">연결 확인</Button>
				<Button variant="primary">저장</Button>
			</>
		),
	},
	play: async () => {
		const dialog = screen.getByRole("dialog");
		await waitFor(() => expect(dialog).toBeVisible());
		await waitFor(() => expect(dialog.getAnimations({ subtree: true })).toEqual([]));
		const [status, input, cancel] = [
			screen.getByRole("status"),
			screen.getByRole("textbox"),
			screen.getByRole("button", { name: "취소" }),
		].map((element) => element.getBoundingClientRect());
		// 본문 왼쪽 선에서 시작해 버튼과 같은 줄에 선다.
		expect(status.left).toBe(input.left);
		expect(status.right).toBeLessThan(cancel.left);
		expect(status.top + status.height / 2).toBeCloseTo(cancel.top + cancel.height / 2, 0);
	},
};

const FOLDERS = [
	{ id: "cover", name: "표지" },
	{ id: "people", name: "인물" },
	{ id: "guide", name: "안내" },
] as const;

const FILES = [
	...Array.from({ length: 16 }, (_, index) => ({ name: `둑길 ${index + 1}.jpg`, folder: null as string | null })),
	{ name: "표지 1.jpg", folder: "cover" },
	{ name: "표지 2.jpg", folder: "cover" },
	{ name: "인물 1.jpg", folder: "people" },
	{ name: "안내 지도.png", folder: "guide" },
];

function MediaPickerDialogDemo() {
	const [folder, setFolder] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [picked, setPicked] = useState("둑길 1.jpg");
	const needle = query.trim();
	const currentFolder = FOLDERS.find((item) => item.id === folder);
	const visibleFolders = folder === null && needle === "" ? FOLDERS : [];
	const visibleFiles = FILES.filter((file) => {
		if (needle !== "") return file.name.includes(needle);
		return file.folder === folder;
	});
	const title = currentFolder ? (
		<span className="inline-flex min-w-0 max-w-full items-center gap-0.5">
			<span className="shrink-0">
				<HeaderCrumbButton flushStart onClick={() => setFolder(null)}>
					이미지 고르기
				</HeaderCrumbButton>
			</span>
			<span aria-hidden="true" className="shrink-0 text-ink-soft">
				<Icon icon={ChevronRight} size="sm" />
			</span>
			<span className="min-w-0 truncate ps-1">{currentFolder.name}</span>
		</span>
	) : (
		"이미지 고르기"
	);
	return (
		<Dialog
			defaultOpen
			size="lg"
			title={title}
			headerActions={
				<>
					<div className="w-56">
						<SearchInput
							size="sm"
							aria-label="이미지 검색"
							placeholder="파일 이름 검색"
							value={query}
							onValueChange={setQuery}
						/>
					</div>
					<Button variant="secondary" size="sm">
						<Icon icon={Upload} size="sm" />
						올리기
					</Button>
				</>
			}
			actions={
				<>
					<Button variant="quiet" size="sm">
						취소
					</Button>
					<Button variant="primary" size="sm">
						넣기
					</Button>
				</>
			}
		>
			<div className="flex min-h-full flex-col gap-4">
				{folder !== null || visibleFolders.length > 0 ? (
					<div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-2.5">
						{folder !== null ? (
							<button
								type="button"
								onClick={() => setFolder(null)}
								className={`state-layer flex h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-control border border-line border-dashed bg-transparent px-3.5 text-ink-soft text-type-menu outline-none hover:border-line-strong hover:text-ink ${focusRing}`}
							>
								<Icon icon={FolderUp} size="sm" />
								<span className="truncate font-medium">상위 폴더</span>
							</button>
						) : null}
						{visibleFolders.map((item) => (
							<button
								key={item.id}
								type="button"
								onClick={() => setFolder(item.id)}
								className={`state-layer flex h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-control border border-line bg-fill px-3.5 text-ink text-type-menu outline-none ${focusRing}`}
							>
								<Icon icon={Folder} size="sm" soft />
								<span className="truncate font-medium">{item.name}</span>
							</button>
						))}
					</div>
				) : null}
				{visibleFiles.length === 0 ? (
					<div className="flex flex-1 items-center justify-center">
						<EmptyState title="파일이 없어요" />
					</div>
				) : (
					// 실제 미디어 고르기는 관리 화면의 PickTile을 쓴다. 여기서는 같은 격자 · 둥근 고르기 표시 · 테두리로 자리만 보인다.
					<RadioGroup aria-label="이미지" value={picked} onValueChange={(value) => setPicked(String(value))}>
						<div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-5">
							{visibleFiles.map((file) => (
								<div key={file.name} className="group/tile relative flex min-w-0 flex-col gap-2">
									<span
										className={`block h-36 rounded-block border bg-fill transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none ${
											picked === file.name
												? "border-primary ring-2 ring-primary"
												: "border-line group-hover/tile:border-line-strong"
										}`}
									/>
									<span className="truncate font-semibold text-ink text-type-menu">{file.name}</span>
									<span className="absolute start-2 top-2">
										<Radio variant="badge" value={file.name} aria-label={file.name} />
									</span>
								</div>
							))}
						</div>
					</RadioGroup>
				)}
				<LoadMore label="더 보기" paused onLoadMore={fn()} />
			</div>
		</Dialog>
	);
}

export const SizeLg: Story = {
	name: "넓게 · 스크롤되는 내용",
	parameters: { docs: { story: { inline: false, iframeHeight: 640 } } },
	render: () => <MediaPickerDialogDemo />,
	play: async ({ userEvent }) => {
		const dialog = await screen.findByRole("dialog", { name: "이미지 고르기" });
		await waitFor(() => expect(dialog).toBeVisible());
		await expect(dialog).toHaveAttribute("data-size", "lg");
		await expect(screen.getByRole("button", { name: "닫기" })).toBeVisible();
		await expect(screen.getByRole("searchbox", { name: "이미지 검색" })).toBeVisible();
		await expect(screen.getByRole("button", { name: "표지" })).toBeVisible();
		const footer = dialog.querySelector('[data-slot="dialog-footer"]') as HTMLElement;
		await expect(dialog.offsetHeight).toBe(Math.min(592, window.innerHeight - 32));
		const body = dialog.querySelector('[data-slot="dialog-body"]') as HTMLElement;
		await expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
		await expect(getComputedStyle(footer).borderTopWidth).toBe("1px");
		// 버튼 줄은 판 가장자리까지 닿는 49px 띠다(선 1 + 위아래 10 + 28px 버튼).
		await expect(footer.offsetHeight).toBe(49);
		await expect(footer.getBoundingClientRect().bottom).toBeCloseTo(dialog.getBoundingClientRect().bottom, 1);
		await userEvent.click(screen.getByRole("radio", { name: "둑길 2.jpg" }));
		await expect(screen.getByRole("radio", { name: "둑길 2.jpg" })).toBeChecked();
	},
};

/** 대화창 제목 안의 경로 단추는 화면 제목 크기(20px)가 아니라 대화창 제목 크기를 따른다. */
export const CrumbInTitle: Story = {
	name: "제목 안의 경로 · 글자 크기가 같다",
	parameters: { docs: { story: { inline: false, iframeHeight: 640 } } },
	render: () => <MediaPickerDialogDemo />,
	play: async ({ userEvent }) => {
		await userEvent.click(await screen.findByRole("button", { name: "표지" }));
		const crumb = await screen.findByRole("button", { name: "이미지 고르기" });
		const title = crumb.closest('[data-slot="dialog-title"]') as HTMLElement;
		await expect(getComputedStyle(crumb).fontSize).toBe(getComputedStyle(title).fontSize);
	},
};

/** 앱 화면의 층을 물려주는 화면에서 연 대화상자. 그 안의 편집기가 글 아래에 메뉴를 띄운다. */
function DialogOverWorkspace() {
	const [layer, setLayer] = useState<HTMLElement | null>(null);
	const [line, setLine] = useState<HTMLElement | null>(null);
	return (
		<OverlayHostProvider workspaceLayer={layer} scrollLayer={layer} viewport={layer}>
			<div ref={setLayer} />
			<Dialog defaultOpen title="조각">
				<p ref={setLine} className="m-0 text-type-menu">
					본문 한 줄
				</p>
				<Anchored anchor={line} place="below-start">
					<Button>블록 넣기</Button>
				</Anchored>
			</Dialog>
		</OverlayHostProvider>
	);
}

export const AnchoredInside: Story = {
	name: "안에서 띄운 편집기 메뉴는 창 위에 선다",
	render: () => <DialogOverWorkspace />,
	play: async () => {
		const item = await screen.findByRole("button", { name: "블록 넣기" });
		await waitFor(() => {
			const { left, top, width, height } = item.getBoundingClientRect();
			expect(item.contains(document.elementFromPoint(left + width / 2, top + height / 2))).toBe(true);
		});
	},
};

/** 안에 편집기를 둔 대화상자. 메뉴를 닫은 Escape만 표시해 창을 남기고, 아무것도 닫지 않은 `preventDefault()` Escape는 창을 닫는다. */
function DialogWithEditor({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
	const [line, setLine] = useState<HTMLElement | null>(null);
	const [menuOpen, setMenuOpen] = useState(true);
	return (
		<Dialog defaultOpen title="조각" onOpenChange={onOpenChange}>
			<div ref={setLine}>
				<Input
					aria-label="본문"
					onKeyDown={(event) => {
						if (event.key !== "Escape") return;
						event.preventDefault();
						if (menuOpen) {
							markDialogEscapeHandled(event.nativeEvent);
							setMenuOpen(false);
						}
					}}
				/>
			</div>
			<Anchored anchor={line} place="below-start">
				<Input aria-label="링크" />
			</Anchored>
		</Dialog>
	);
}

export const HandledEscape: Story = {
	name: "안의 편집기가 쓴 Escape로는 닫히지 않는다",
	args: { onOpenChange: fn() },
	render: ({ onOpenChange }) => <DialogWithEditor onOpenChange={onOpenChange} />,
	play: async ({ args, userEvent }) => {
		const body = await screen.findByRole("textbox", { name: "본문" });
		await userEvent.click(body);
		// 첫 Escape는 열린 메뉴를 닫고 창을 남긴다.
		await userEvent.keyboard("{Escape}");
		await userEvent.click(screen.getByRole("textbox", { name: "링크" }));
		await userEvent.keyboard("{Escape}");
		await expect(args.onOpenChange).not.toHaveBeenCalled();
		// 열린 메뉴가 없으면 ProseMirror가 `preventDefault()`만 부른 Escape라도 창이 닫힌다.
		await userEvent.click(body);
		await userEvent.keyboard("{Escape}");
		await expect(args.onOpenChange).toHaveBeenCalledWith(false);
	},
};

const PIECES = [
	{ id: "short", title: "인박스와 초안의 경계", lines: 2, tags: 2 },
	{ id: "long", title: "긴 본문", lines: 40, tags: 30 },
] as const;

/** 조각을 읽으며 정리하는 창. 바닥 줄의 단추로 창을 연 채 다른 조각으로 넘긴다. */
function SplitDialogDemo({ notice }: { notice?: string }) {
	const [index, setIndex] = useState(0);
	const piece = PIECES[index] ?? PIECES[0];
	return (
		<Dialog
			defaultOpen
			title={piece.title}
			contentKey={piece.id}
			notice={notice ? <Banner tone="error">{notice}</Banner> : undefined}
			side={{
				label: "조각 정리",
				start: (
					<ToggleButton size="sm" pressed={false}>
						<span className="flex items-center gap-1.5">
							<Icon icon={BookmarkPlus} size="sm" />
							초안에 담기
						</span>
					</ToggleButton>
				),
				tools: (
					<>
						<Button variant="quiet" size="sm" iconOnly aria-label="보관">
							<Icon icon={Archive} size="sm" />
						</Button>
						<Button variant="quiet" size="sm" iconOnly aria-label="삭제">
							<Icon icon={Trash2} size="sm" />
						</Button>
					</>
				),
				footer: (
					<div className="flex items-center gap-1">
						<span className="flex-1 text-ink-soft text-type-label tabular-nums">
							{index + 1} / {PIECES.length}
						</span>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							focusableWhenDisabled
							aria-label="이전 조각"
							disabled={index === 0}
							onClick={() => setIndex(0)}
						>
							<Icon icon={ChevronLeft} size="sm" />
						</Button>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							focusableWhenDisabled
							aria-label="다음 조각"
							disabled={index === 1}
							onClick={() => setIndex(1)}
						>
							<Icon icon={ChevronRight} size="sm" />
						</Button>
					</div>
				),
				children: (
					<SectionStack>
						<StackSection title="정보" size="sm">
							<DetailList>
								<DetailItem label="모은 날">2027. 1. 1.</DetailItem>
							</DetailList>
						</StackSection>
						<StackSection title="태그" size="sm">
							<div className="flex flex-wrap gap-1.5">
								{Array.from({ length: piece.tags }, (_, order) => `조금 긴 태그 ${order + 1}`).map((tag) => (
									<Chip key={tag} onRemove={fn()} removeLabel={`${tag} 지우기`}>
										{tag}
									</Chip>
								))}
							</div>
						</StackSection>
					</SectionStack>
				),
			}}
		>
			<div className="flex flex-col gap-3">
				<Textarea variant="page-title" rows={1} aria-label="제목" defaultValue={piece.title} />
				{Array.from({ length: piece.lines }, (_, order) => `${order + 1}번째 문단이다.`).map((line) => (
					<p key={line} className="m-0 text-type-body">
						{line}
					</p>
				))}
			</div>
		</Dialog>
	);
}

const scrollers = (dialog: HTMLElement) =>
	(["dialog-body", "dialog-side"] as const).map(
		(slot) => dialog.querySelector(`[data-slot="${slot}"] [data-slot="scroll-area-viewport"]`) as HTMLElement,
	) as [HTMLElement, HTMLElement];

export const Split: Story = {
	name: "두 구역 · 담긴 것이 바뀌어도 높이와 넘기는 단추가 제자리에 있고 따로 스크롤된다",
	parameters: { docs: { story: { inline: false, iframeHeight: 720 } } },
	render: () => <SplitDialogDemo />,
	play: async ({ userEvent }) => {
		const dialog = await screen.findByRole("dialog", { name: "인박스와 초안의 경계" });
		await waitFor(() => expect(dialog).toBeVisible());
		// 읽는 창이라 창 자체가 초점을 받는다.
		await waitFor(() => expect(dialog).toHaveFocus());
		const room = window.innerHeight - 32;
		const wide = window.innerWidth >= 792;
		const side = screen.getByRole("region", { name: "조각 정리" });
		const stacked = window.innerWidth < 640;
		const height = (content: number) => Math.min(stacked ? content : 600, room);
		await expect(dialog.offsetHeight).toBe(height(400));
		if (wide) {
			await expect(dialog.offsetWidth).toBe(760);
			await expect(side.offsetWidth).toBe(248);
			await expect(side.offsetHeight).toBe(dialog.offsetHeight);
			// 구역 선은 곁 구역의 끝에서 끝까지 선다.
			await expect(side.querySelector<HTMLElement>('[data-slot="stack-section"]')?.offsetWidth).toBe(side.clientWidth);
		}

		const next = screen.getByRole("button", { name: "다음 조각" });
		// 창이 커지며 열리는 동안에는 자리를 잴 수 없다.
		await Promise.all(dialog.getAnimations().map((animation) => animation.finished));
		const before = next.getBoundingClientRect().top;
		await userEvent.click(next);
		// 창은 그대로 두고 담긴 것만 바뀐다. 끝에 닿은 단추도 초점을 지킨다.
		await expect(screen.getByRole("dialog", { name: "긴 본문" })).toBe(dialog);
		await expect(next).toHaveFocus();
		await expect(next).toHaveAttribute("aria-disabled", "true");
		await expect(dialog.offsetHeight).toBe(height(672));
		if (!stacked) await expect(next.getBoundingClientRect().top).toBe(before);
		const [main, aside] = scrollers(dialog);
		await expect(main.scrollHeight).toBeGreaterThan(main.clientHeight);
		if (wide) await expect(main.clientHeight).toBe(dialog.offsetHeight);
		// 태그가 아무리 많아도 머리 줄과 바닥 줄은 창 안에 남는다.
		await expect(aside.scrollHeight).toBeGreaterThan(aside.clientHeight);
		await expect(next.getBoundingClientRect().bottom).toBeLessThan(dialog.getBoundingClientRect().bottom);
		main.scrollTop = 200;
		await expect(aside.scrollTop).toBe(0);

		await userEvent.click(screen.getByRole("button", { name: "이전 조각" }));
		await userEvent.click(next);
		await expect(scrollers(dialog)[0].scrollTop).toBe(0);
	},
};

export const SplitNotice: Story = {
	name: "두 구역 · 알림은 본문을 내려도 남는다",
	parameters: { docs: { story: { inline: false, iframeHeight: 720 } } },
	render: () => <SplitDialogDemo notice="저장하지 못했어요" />,
	play: async ({ userEvent }) => {
		const dialog = await screen.findByRole("dialog");
		await userEvent.click(screen.getByRole("button", { name: "다음 조각" }));
		const alert = screen.getByRole("alert");
		// 창이 커지며 열리는 동안에는 자리를 잴 수 없다.
		await Promise.all(dialog.getAnimations().map((animation) => animation.finished));
		const before = alert.getBoundingClientRect().top;
		const [main] = scrollers(dialog);
		main.scrollTop = main.scrollHeight;
		await waitFor(() => expect(main.scrollTop).toBeGreaterThan(0));
		await expect(alert.getBoundingClientRect().top).toBe(before);
	},
};
