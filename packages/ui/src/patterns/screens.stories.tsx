import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	ArrowDown,
	BookOpen,
	Check,
	ChevronDown,
	ChevronRight,
	Ellipsis,
	Eye,
	FilePenLine,
	FileText,
	Folder,
	Languages,
	LayoutGrid,
	List,
	PanelRight,
	Plus,
	Search,
	SlidersHorizontal,
	X,
} from "lucide-react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import {
	Button,
	Checkbox,
	ContextMenu,
	ContextMenuItem,
	ContextMenuSeparator,
	DiffAdded,
	DiffRemoved,
	Field,
	Icon,
	Input,
	Menu,
	MenuItem,
	MenuSeparator,
	MontiMotion,
	MultiSelect,
	type Proposal,
	Select,
	SplitButton,
	StatusDot,
	type StatusDotValue,
	Switch,
	Tab,
	TabList,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Tabs,
	Textarea,
} from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";
import { DEMO_SUMMARY, DemoBulkActions, DemoChatInput, DemoConversation, DemoSidebar } from "../stories/demo.tsx";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { BulkActionBar } from "./bulk-action-bar.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { PageHeader, PageSection, PageShell, WorkspaceShell } from "./page-shell.tsx";
import { Pager, StatusBar } from "./status-bar.tsx";
import { SuggestedText, SuggestionCard } from "./suggestion.tsx";

// 시안(목록 · 설정 · 편집)을 부품만으로 다시 세운 화면 미리보기. 다홍과 중립색의 실제 균형을 밝은/어두운 테마에서 본다.
// 화면 하나가 문서 쪽을 덮지 않게 문서(--docs)에서는 뺀다. 목록은 기초 Table로 서고, 체크박스로 줄을 고른다.
// 바깥 틀은 언제나 [왼쪽 작업 칸] + [오른쪽 Monti AI 칸(열렸을 때)]이다. 편집 화면은 목록 사이드바 없이 작업 칸을 다 쓰고,
// 그 안에서 [본문] + [글 설정]이 서며, Monti AI를 열면 둘 다 왼쪽으로 밀린다.
const meta: Meta = { title: "Overview/Screens", tags: ["!autodocs"], parameters: { layout: "fullscreen" } };
export default meta;

type Row = {
	title: string;
	slug: string;
	status: StatusDotValue;
	/** 미번역 행일 때 원문 언어 코드(예: "KO"). */
	fallbackLocale?: string;
	tags: string;
	author: string;
	/** 이 글이 가진 언어 코드 목록(예: ["KO", "EN", "JA"]). */
	locales: readonly string[];
	date: string;
	/** 시트 · 카드 미리보기에 들어가는 본문 발췌. */
	excerpt?: string;
};

const DEFAULT_EXCERPT =
	"관리 화면에서 글을 쓰고 정리할 때 알아두면 좋은 기본 흐름을 차근차근 기록해 둔다. 초안은 언제든 다시 열어 다듬을 수 있다.";

const ROWS: Row[] = [
	{
		title: "API 키 넣기",
		slug: "post-11",
		status: "changed",
		tags: "리뷰, 번역",
		author: "정유나",
		locales: ["KO", "EN", "JA"],
		date: "08. 15",
		excerpt:
			"설정의 API 키 탭에서 새 키를 만든다. 키는 처음 만들 때 한 번만 보이므로 곧바로 사이트 환경 변수에 옮겨 두는 편이 안전하다.",
	},
	{
		title: "휴지통에서 되살리기",
		slug: "post-12",
		status: "published",
		tags: "기술, 사진",
		author: "Alex Kim",
		locales: ["KO", "EN"],
		date: "08. 06",
		excerpt:
			"실수로 지운 글과 폴더는 휴지통에 30일 동안 남는다. 원래 폴더가 그대로 있다면 제자리로 돌아오고, 없다면 루트로 복원된다.",
	},
	{
		title: "본문 블록 둘러보기",
		slug: "post-13",
		status: "draft",
		tags: "디자인, 메모",
		author: "김하늘",
		locales: ["KO"],
		date: "07. 28",
		excerpt:
			"제목, 문단, 인용, 코드 블록, 표까지 슬래시 한 번으로 바로 꺼내 쓸 수 있다. 마크다운 단축 입력도 그대로 동작한다.",
	},
	{
		title: "코드 블록 쓰기",
		slug: "post-14",
		status: "published",
		tags: "번역, 안내",
		author: "이도윤",
		locales: ["KO", "EN", "JA", "DE"],
		date: "07. 19",
		excerpt:
			"백틱 세 개 뒤에 언어 이름을 적으면 문법 강조가 바로 켜진다. 파일 이름이나 복사 버튼도 코드 블록 머리에서 설정할 수 있다.",
	},
	{
		title: "표 넣기",
		slug: "post-15",
		status: "changed",
		tags: "사진, 소식",
		author: "박서연",
		locales: ["KO", "DE"],
		date: "07. 10",
		excerpt:
			"비교 데이터나 일정을 정리할 때 표 블록을 쓴다. 열 너비는 경계선을 끌어 맞추고, 정렬과 머리 행 토글도 칸 안에서 바로 바꾼다.",
	},
	{
		title: "블로그를 다시 만든 이유",
		slug: "post-16",
		status: "untranslated",
		fallbackLocale: "KO",
		tags: "안내, 소식",
		author: "최민준",
		locales: ["KO"],
		date: "07. 01",
		excerpt:
			"글을 쓰다가 던져 놓고 다시 꺼내 다듬을 수 있는 가벼운 개인 작업실이 필요했다. 무거운 설정 대신 글쓰기 흐름 자체에 집중했다.",
	},
	{
		title: "그림과 캡션",
		slug: "post-17",
		status: "draft",
		tags: "안내, 기술",
		author: "정유나",
		locales: ["KO", "EN"],
		date: "06. 22",
		excerpt:
			"이미지를 끌어다 놓으면 자동으로 WebP로 가볍게 줄어든다. 캡션과 대체 텍스트를 바로 아래 줄에서 함께 적어 둔다.",
	},
	{
		title: "인용과 구분선",
		slug: "post-18",
		status: "published",
		tags: "소식, 디자인",
		author: "Alex Kim",
		locales: ["KO"],
		date: "06. 13",
		excerpt:
			"긴 글에서 호흡을 끊어 주는 가장 좋은 방법은 짤막한 인용과 여백이다. 구분선은 꼭 장면이 바뀔 때만 아껴 쓴다.",
	},
	{
		title: "초안과 발행본",
		slug: "post-19",
		status: "changed",
		tags: "리뷰, 번역",
		author: "김하늘",
		locales: ["KO", "EN"],
		date: "06. 04",
	},
	{
		title: "바뀐 글 다시 발행하기",
		slug: "post-20",
		status: "published",
		tags: "기술, 사진",
		author: "이도윤",
		locales: ["KO", "JA"],
		date: "05. 26",
	},
	{
		title: "언어별 주소",
		slug: "post-21",
		status: "draft",
		tags: "디자인, 메모",
		author: "박서연",
		locales: ["KO", "JA"],
		date: "05. 17",
	},
	{
		title: "여러 글 옮기기",
		slug: "post-22",
		status: "published",
		tags: "번역, 안내",
		author: "최민준",
		locales: ["KO", "EN", "JA", "DE"],
		date: "05. 08",
	},
	{
		title: "템플릿으로 시작하기",
		slug: "post-23",
		status: "changed",
		tags: "사진, 소식",
		author: "정유나",
		locales: ["KO"],
		date: "04. 29",
	},
	{
		title: "빠른 길잡이",
		slug: "post-24",
		status: "published",
		tags: "메모, 리뷰",
		author: "Alex Kim",
		locales: ["KO", "EN"],
		date: "04. 20",
	},
	{
		title: "자주 묻는 것",
		slug: "post-25",
		status: "draft",
		tags: "안내, 기술",
		author: "김하늘",
		locales: ["KO", "EN"],
		date: "04. 11",
	},
	{
		title: "다음 판에서 바뀌는 것",
		slug: "post-26",
		status: "published",
		tags: "소식, 메모",
		author: "이도윤",
		locales: ["KO", "DE"],
		date: "04. 02",
	},
];

/** 처음부터 골라 둔 글(일괄 작업 막대가 함께 보이게). */
const PICKED = ["post-14", "post-15", "post-17"];

/** 가리키거나 고른 줄에서만 보이는 것(주소 · 더보기). */
const ON_ROW = "invisible in-data-[state=selected]:visible in-[[data-slot=table-row]:hover]:visible";

function PostRow({ row, picked, onPick }: { row: Row; picked: boolean; onPick: (on: boolean) => void }) {
	const muted = row.status === "untranslated";
	return (
		<ContextMenu
			trigger={
				<TableRow selected={picked}>
					<TableCell compact>
						<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
					</TableCell>
					<TableCell>
						<StatusDot status={row.status} />
					</TableCell>
					<TableCell grow>
						<span className="flex min-w-0 items-center gap-2">
							<strong className={muted ? "truncate font-normal text-ink-soft" : "truncate font-medium text-ink"}>
								{row.title}
							</strong>
							{row.fallbackLocale ? (
								<span className="shrink-0 rounded-mark bg-fill px-1.5 py-0.5 font-mono text-ink-soft text-type-caption">
									{row.fallbackLocale}
								</span>
							) : null}
						</span>
					</TableCell>
					<TableCell>
						<span className="text-ink-soft">{row.tags}</span>
					</TableCell>
					<TableCell>
						<span className="text-ink-soft tabular-nums">{row.date}</span>
					</TableCell>
					<TableCell compact>
						<span className={ON_ROW}>
							<Button variant="quiet" size="sm" iconOnly aria-label="더보기">
								<Icon icon={Ellipsis} />
							</Button>
						</span>
					</TableCell>
				</TableRow>
			}
		>
			<ContextMenuItem>열기</ContextMenuItem>
			{muted ? null : <ContextMenuItem>{row.status === "published" ? "발행 취소" : "발행"}</ContextMenuItem>}
			<ContextMenuItem>복제</ContextMenuItem>
			<ContextMenuItem>폴더로 옮기기</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem danger>휴지통으로</ContextMenuItem>
		</ContextMenu>
	);
}

/** 화면 바깥 틀: 왼쪽 작업 칸(목록 · 설정 · 편집)과, 열려 있으면 오른쪽 끝에 붙는 Monti AI 칸. */
function Workspace({ ai, children }: { ai: { open: boolean; close: () => void }; children: ReactNode }) {
	return (
		<WorkspaceShell floatingPanel={ai.open ? <DemoAiPanel onClose={ai.close} /> : undefined}>{children}</WorkspaceShell>
	);
}

/** 오른쪽 아래에 뜨는 컴팩트 Monti AI 플로팅 채팅 창. */
function DemoAiPanel({ onClose }: { onClose: () => void }) {
	return (
		<AiChatPanel
			title="'API 키 넣기' 요약 다듬기"
			onClose={onClose}
			onExpand={() => {}}
			thinking
			onHistory={() => {}}
			onNewChat={() => {}}
			footer={<DemoChatInput entry="API 키 넣기" streaming />}
			anchorId="m1"
		>
			<DemoConversation />
		</AiChatPanel>
	);
}

/** 상태 줄 오른쪽 끝의 Monti 버튼. */
function Launcher({ ai, badgeCount }: { ai: { open: boolean; toggle: () => void }; badgeCount?: number }) {
	return (
		<MontiLauncher state={ai.open ? "working" : "idle"} badgeCount={badgeCount} active={ai.open} onClick={ai.toggle} />
	);
}

function useAi(start: boolean) {
	const [open, setOpen] = useState(start);
	return { open, toggle: () => setOpen((on) => !on), close: () => setOpen(false) };
}

/** 안 A (Finder / Apple Notes 문서 시트형) 폴더 실루엣 타일. */
function FolderSheetTile({ name, count, onOpen }: { name: string; count: number; onOpen: () => void }) {
	return (
		<button
			type="button"
			onClick={onOpen}
			className={`group/tile flex cursor-pointer flex-col items-start gap-2 rounded-around-1/block p-1 text-start outline-none transition-colors ${focusRing}`}
		>
			<div className="flex aspect-4/3 w-full items-center justify-center rounded-block bg-fill/60 transition-colors group-hover/tile:bg-fill">
				<svg aria-hidden="true" viewBox="0 0 88 68" className="h-16 w-20">
					<path
						d="M8 14C8 10.686 10.686 8 14 8H33.5C35.8 8 37.9 9.2 39.1 11.2L41.8 15.6C42.5 16.8 43.8 17.5 45.2 17.5H74C77.314 17.5 80 20.186 80 23.5V54C80 57.314 77.314 60 74 60H14C10.686 60 8 57.314 8 54V14Z"
						className="fill-line"
					/>
					<rect
						x="8"
						y="21"
						width="72"
						height="39"
						rx="7"
						className="fill-fill transition-colors group-hover/tile:fill-line"
					/>
				</svg>
			</div>
			<div className="flex w-full min-w-0 flex-col gap-0.5 px-1">
				<strong className="truncate font-semibold text-ink text-type-menu">{name}</strong>
				<span className="text-ink-soft text-type-caption tabular-nums">{count}편</span>
			</div>
		</button>
	);
}

/** 안 A (Finder / Apple Notes 문서 시트형) 4:3 종이 시트(상태 · 발췌 · 태그) + 바깥 제목 · 수정일. */
function PostSheetTile({ row, picked, onPick }: { row: Row; picked: boolean; onPick: (on: boolean) => void }) {
	const muted = row.status === "untranslated";
	const excerpt = row.excerpt ?? DEFAULT_EXCERPT;
	const tags = row.tags.split(", ").filter(Boolean);
	return (
		<ContextMenu
			trigger={
				<div
					data-state={picked ? "selected" : undefined}
					className="group/tile flex flex-col gap-2 rounded-around-1/block p-1"
				>
					<div className="relative flex aspect-4/3 w-full flex-col gap-2 overflow-hidden rounded-block border border-line bg-block p-3.5 transition-all group-hover/tile:border-line-strong group-data-[state=selected]/tile:border-ink group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-ink/15">
						<div className="flex items-center justify-between gap-2">
							<StatusDot status={row.status} />
							<span className="invisible group-hover/tile:visible group-data-[state=selected]/tile:visible">
								<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
							</span>
						</div>
						<p className="m-0 line-clamp-3 text-[11px] text-ink-soft leading-relaxed">{excerpt}</p>
						<div className="mt-auto flex flex-wrap items-center gap-1">
							{tags.map((tag) => (
								<span key={tag} className="rounded-mark bg-fill px-2 py-0.5 text-[10.5px] text-ink-soft leading-tight">
									{tag}
								</span>
							))}
						</div>
					</div>
					<div className="flex min-w-0 items-baseline justify-between gap-2 px-1">
						<div className="flex min-w-0 items-center gap-1.5">
							<strong
								className={
									muted
										? "truncate font-medium text-ink-soft text-type-menu"
										: "truncate font-semibold text-ink text-type-menu"
								}
							>
								{row.title}
							</strong>
							{row.fallbackLocale ? (
								<span className="shrink-0 rounded-mark bg-fill px-1 py-0.5 font-mono text-ink-soft text-type-caption">
									{row.fallbackLocale}
								</span>
							) : null}
						</div>
						<span className="shrink-0 text-ink-soft text-type-caption tabular-nums">{row.date}</span>
					</div>
				</div>
			}
		>
			<ContextMenuItem>열기</ContextMenuItem>
			{muted ? null : <ContextMenuItem>{row.status === "published" ? "발행 취소" : "발행"}</ContextMenuItem>}
			<ContextMenuItem>복제</ContextMenuItem>
			<ContextMenuItem>폴더로 옮기기</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem danger>휴지통으로</ContextMenuItem>
		</ContextMenu>
	);
}

const LOCALE_LABELS: Record<string, string> = { ko: "한국어", en: "English", ja: "日本語" };

/** Monti 헤더 툴바 표면: Button(secondary)과 같은 평면 톤(bg-fill). */
const PILL_SURFACE = "rounded-control bg-fill transition-colors";

const DEMO_FOLDERS = [
	{ id: "news", name: "소식", parent: null, count: 4 },
	{ id: "guide", name: "안내", parent: null, count: 6 },
	{ id: "domestic", name: "국내", parent: "guide", count: 2 },
] as const;

type DemoFolderId = (typeof DEMO_FOLDERS)[number]["id"];

function folderCrumbs(id: DemoFolderId | null) {
	const list: (typeof DEMO_FOLDERS)[number][] = [];
	let cur = DEMO_FOLDERS.find((item) => item.id === id);
	while (cur) {
		list.unshift(cur);
		cur = DEMO_FOLDERS.find((item) => item.id === cur?.parent);
	}
	return list;
}

/** 헤더 브레드크럼: 루트는 깔끔한 `글`, 폴더 안에서는 `글 › 안내` (상위 클릭으로 복귀). */
function FolderBreadcrumbTitle({
	activeFolder,
	onSelectFolder,
}: {
	activeFolder: DemoFolderId | null;
	onSelectFolder: (next: DemoFolderId | null) => void;
}) {
	const crumbs = folderCrumbs(activeFolder);
	const current = crumbs[crumbs.length - 1];
	if (!current) return "글";
	const ancestors = crumbs.slice(0, -1);

	return (
		<span className="inline-flex min-w-0 items-center gap-1">
			<button
				type="button"
				onClick={() => onSelectFolder(null)}
				className={`state-layer -ms-1 inline-flex cursor-pointer items-center rounded-control px-1 font-medium text-ink-soft outline-none hover:text-ink ${focusRing}`}
			>
				글
			</button>
			{ancestors.map((crumb) => (
				<span key={crumb.id} className="inline-flex items-center gap-1">
					<span aria-hidden="true" className="text-ink-soft/60">
						<Icon icon={ChevronRight} size="sm" />
					</span>
					<button
						type="button"
						onClick={() => onSelectFolder(crumb.id)}
						className={`state-layer inline-flex cursor-pointer items-center rounded-control px-1 font-medium text-ink-soft outline-none hover:text-ink ${focusRing}`}
					>
						{crumb.name}
					</button>
				</span>
			))}
			<span aria-hidden="true" className="text-ink-soft/60">
				<Icon icon={ChevronRight} size="sm" />
			</span>
			<span className="truncate text-ink">{current.name}</span>
		</span>
	);
}

function ListScreen() {
	const ai = useAi(false);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(PICKED));
	const [locale, setLocale] = useState("ko");
	const [view, setView] = useState<"list" | "sheet">("list");
	const [activeFolder, setActiveFolder] = useState<DemoFolderId | null>(null);
	const [searchOpen, setSearchOpen] = useState(false);
	const [query, setQuery] = useState("");
	const visibleFolders = DEMO_FOLDERS.filter((folder) => folder.parent === activeFolder);
	const visibleRows =
		activeFolder === null
			? ROWS
			: activeFolder === "news"
				? ROWS.slice(0, 4)
				: activeFolder === "guide"
					? ROWS.slice(4, 10)
					: ROWS.slice(10, 12);
	const pick = (slug: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(slug);
			else next.delete(slug);
			return next;
		});
	const selectFolder = (next: DemoFolderId | null) => {
		setActiveFolder(next);
		setPicked(new Set());
	};
	const all = visibleRows.length > 0 && visibleRows.every((row) => picked.has(row.slug));
	return (
		<Workspace ai={ai}>
			<PageShell
				sidebar={<DemoSidebar active="posts" />}
				header={
					<PageHeader
						title={<FolderBreadcrumbTitle activeFolder={activeFolder} onSelectFolder={selectFolder} />}
						meta={`${visibleRows.length}편`}
						actions={
							<div className="flex items-center gap-2">
								<Menu
									trigger={
										<Button variant="secondary" aria-label="폴더 바로 이동">
											<Icon icon={Folder} size="sm" soft />
											{DEMO_FOLDERS.find((folder) => folder.id === activeFolder)?.name ?? "폴더"}
											<Icon icon={ChevronDown} size="sm" />
										</Button>
									}
								>
									<MenuItem onClick={() => selectFolder(null)}>
										<Icon icon={FileText} size="sm" />
										<span className="flex-1">최상위</span>
										{activeFolder === null ? <Icon icon={Check} size="sm" /> : null}
									</MenuItem>
									<MenuSeparator />
									{DEMO_FOLDERS.map((folder) => (
										<MenuItem key={folder.id} onClick={() => selectFolder(folder.id)}>
											<span className={`flex flex-1 items-center gap-2 ${folder.parent ? "ps-5" : ""}`}>
												<Icon icon={Folder} size="sm" />
												<span>{folder.name}</span>
											</span>
											{activeFolder === folder.id ? <Icon icon={Check} size="sm" /> : null}
										</MenuItem>
									))}
								</Menu>
								<Menu
									trigger={
										<Button variant="secondary" aria-label="콘텐츠 언어">
											{LOCALE_LABELS[locale]}
											<Icon icon={ChevronDown} size="sm" />
										</Button>
									}
								>
									{Object.entries(LOCALE_LABELS).map(([code, label]) => (
										<MenuItem key={code} onClick={() => setLocale(code)}>
											{label}
										</MenuItem>
									))}
								</Menu>
								<fieldset
									aria-label="보기 방식"
									className={`m-0 inline-flex h-7.5 items-center gap-0.5 border-0 p-0.5 ${PILL_SURFACE}`}
								>
									<Tooltip label="목록 보기">
										<button
											type="button"
											aria-label="목록 보기"
											aria-pressed={view === "list"}
											onClick={() => setView("list")}
											className={`inline-flex h-full w-7.5 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:text-ink aria-pressed:bg-selected aria-pressed:text-ink ${focusRing}`}
										>
											<Icon icon={List} size="sm" />
										</button>
									</Tooltip>
									<Tooltip label="시트 보기">
										<button
											type="button"
											aria-label="시트 보기"
											aria-pressed={view === "sheet"}
											onClick={() => setView("sheet")}
											className={`inline-flex h-full w-7.5 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:text-ink aria-pressed:bg-selected aria-pressed:text-ink ${focusRing}`}
										>
											<Icon icon={LayoutGrid} size="sm" />
										</button>
									</Tooltip>
								</fieldset>
								<Tooltip label="새 글">
									<Button variant="secondary" iconOnly aria-label="새 글">
										<Icon icon={Plus} size="sm" />
									</Button>
								</Tooltip>
								{searchOpen || query ? (
									<div
										className={`flex h-7.5 w-52 items-center gap-1.5 border border-transparent ps-3 pe-1.5 text-ink-soft focus-within:border-focus focus-within:ring-3 focus-within:ring-focus/16 dark:focus-within:ring-focus/24 ${PILL_SURFACE}`}
									>
										<Icon icon={Search} size="sm" />
										<input
											ref={(node) => {
												if (searchOpen && node) node.focus();
											}}
											type="search"
											value={query}
											aria-label="제목 · 주소로 찾기"
											placeholder="검색"
											onChange={(event) => setQuery(event.target.value)}
											onBlur={() => {
												if (!query) setSearchOpen(false);
											}}
											onKeyDown={(event) => {
												if (event.key === "Escape") {
													setQuery("");
													setSearchOpen(false);
												}
											}}
											className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink text-type-menu outline-none placeholder:text-ink-soft [&::-webkit-search-cancel-button]:appearance-none"
										/>
										<button
											type="button"
											aria-label="검색 닫기"
											onClick={() => {
												setQuery("");
												setSearchOpen(false);
											}}
											className="state-layer inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-control text-ink-soft hover:text-ink"
										>
											<Icon icon={X} size="sm" />
										</button>
									</div>
								) : (
									<Tooltip label="검색">
										<Button variant="secondary" iconOnly aria-label="검색" onClick={() => setSearchOpen(true)}>
											<Icon icon={Search} size="sm" />
										</Button>
									</Tooltip>
								)}
							</div>
						}
					/>
				}
				statusBar={
					<StatusBar
						start={
							<Pager
								page={1}
								totalPages={6}
								previousLabel="이전 쪽"
								nextLabel="다음 쪽"
								onPageChange={() => {}}
								pageSize={25}
								pageSizes={[25, 50, 100]}
								pageSizeLabel="한 쪽에 보일 수"
								formatPageSize={(size) => `${size}개씩`}
								onPageSizeChange={() => {}}
							/>
						}
						plugins={<span>배포 완료 · 3분 전</span>}
						assistant={<Launcher ai={ai} badgeCount={1} />}
					/>
				}
				floatingBar={
					<BulkActionBar count={picked.size} onClear={() => setPicked(new Set())}>
						<DemoBulkActions />
					</BulkActionBar>
				}
			>
				{view === "sheet" ? (
					<div className="grid grid-cols-2 gap-x-4 gap-y-6 pt-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
						{visibleFolders.map((folder) => (
							<FolderSheetTile
								key={folder.id}
								name={folder.name}
								count={folder.count}
								onOpen={() => selectFolder(folder.id)}
							/>
						))}
						{visibleRows.map((row) => (
							<PostSheetTile
								key={row.slug}
								row={row}
								picked={picked.has(row.slug)}
								onPick={(on) => pick(row.slug, on)}
							/>
						))}
					</div>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										aria-label="모두 고르기"
										checked={all}
										indeterminate={picked.size > 0 && !all}
										onCheckedChange={(on) => setPicked(new Set(on ? visibleRows.map((row) => row.slug) : []))}
									/>
								</TableHead>
								<TableHead>
									<span className="inline-flex items-center gap-1">
										상태
										<Icon icon={ChevronDown} size="sm" />
									</span>
								</TableHead>
								<TableHead grow>제목</TableHead>
								<TableHead>
									<span className="inline-flex items-center gap-1">
										태그
										<Icon icon={ChevronDown} size="sm" />
									</span>
								</TableHead>
								<TableHead>
									<span className="inline-flex items-center gap-1">
										수정일
										<Icon icon={ArrowDown} size="sm" />
									</span>
								</TableHead>
								<TableHead compact>
									<Button variant="quiet" size="sm" iconOnly aria-label="열 설정">
										<Icon icon={SlidersHorizontal} size="sm" />
									</Button>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{visibleFolders.map((folder) => (
								<TableRow key={folder.id}>
									<TableCell compact />
									<TableCell />
									<TableCell colSpan={3}>
										<button
											type="button"
											onClick={() => selectFolder(folder.id)}
											className={`flex cursor-pointer items-center gap-2 rounded-mark border-0 bg-transparent p-0 font-medium text-ink outline-none ${focusRing}`}
										>
											<span className="text-ink-soft">
												<Icon icon={Folder} />
											</span>
											{folder.name}
										</button>
									</TableCell>
									<TableCell compact>
										<span className={ON_ROW}>
											<Button variant="quiet" size="sm" iconOnly aria-label={`${folder.name} 폴더 더보기`}>
												<Icon icon={Ellipsis} />
											</Button>
										</span>
									</TableCell>
								</TableRow>
							))}
							{visibleRows.map((row) => (
								<PostRow key={row.slug} row={row} picked={picked.has(row.slug)} onPick={(on) => pick(row.slug, on)} />
							))}
						</TableBody>
					</Table>
				)}
			</PageShell>
		</Workspace>
	);
}

function SettingsScreen() {
	const ai = useAi(false);
	return (
		<Workspace ai={ai}>
			<PageShell
				sidebar={<DemoSidebar active="settings" />}
				width="content"
				header={
					<PageHeader
						title="설정"
						actions={
							<div className="flex items-center gap-2">
								<span className="me-1 text-ink-soft text-type-caption">변경 사항 1</span>
								<Button variant="secondary">모두 되돌리기</Button>
								<Button variant="primary">저장하고 적용</Button>
							</div>
						}
					/>
				}
				statusBar={<StatusBar assistant={<Launcher ai={ai} />} />}
				tabs={
					<Tabs defaultValue="site">
						<TabList>
							<Tab value="site">사이트</Tab>
							<Tab value="locale">언어</Tab>
							<Tab value="collection">컬렉션</Tab>
							<Tab value="keys">API 키</Tab>
							<Tab value="admin">관리자</Tab>
						</TabList>
					</Tabs>
				}
			>
				<PageSection title="이름">
					<Field label="사이트 이름" proposal={DEMO_PROPOSAL}>
						<Input
							value="example.dev"
							onChange={() => {}}
							diff={
								<>
									<DiffRemoved>내 블로그</DiffRemoved> <DiffAdded>example.dev</DiffAdded>
								</>
							}
						/>
					</Field>
				</PageSection>
				<PageSection title="글 쓰는 방식">
					<Field label="말투와 규칙">
						<Textarea
							rows={4}
							defaultValue={
								"'~다'체로 쓴다. 한 문장은 짧게, 영어 낱말은 꼭 필요할 때만.\n코드 이름과 제품 이름은 옮기지 않고 그대로 둔다."
							}
						/>
					</Field>
				</PageSection>
				<PageSection title="공개 주소">
					<Field label="주소에 언어 표시">
						<Select
							aria-label="주소에 언어 표시"
							defaultValue="translated"
							options={[
								{ value: "translated", label: "번역만" },
								{ value: "always", label: "항상" },
							]}
						/>
					</Field>
				</PageSection>
			</PageShell>
		</Workspace>
	);
}

const DEMO_PROPOSAL: Proposal = { onReject: () => {}, onAccept: () => {} };
const SPOTS = ["body", "summary", "tags"] as const;
type Spot = (typeof SPOTS)[number];

/** 편집 화면의 제안 셋(본문 하나, 글 설정 둘). 본문과 글 설정이 같은 제안 창 하나를 함께 쓴다. 글 설정 칸으로 가면 그 칸이 보이게 `reveal`을 부른다. */
function useDemoProposals(reveal: () => void) {
	const anchors: Record<Spot, RefObject<HTMLDivElement | null>> = {
		body: useRef<HTMLDivElement>(null),
		summary: useRef<HTMLDivElement>(null),
		tags: useRef<HTMLDivElement>(null),
	};
	const [answers, setAnswers] = useState<Partial<Record<Spot, "accepted" | "rejected">>>({});
	const [at, setAt] = useState<Spot>("body");
	const [open, setOpen] = useState(false);
	const left = SPOTS.filter((spot) => answers[spot] === undefined);
	const show = (spot: Spot) => {
		setAt(spot);
		setOpen(true);
		if (spot !== "body") reveal();
	};
	const step = (by: number) => show(left[(left.indexOf(at) + by + left.length) % left.length] ?? at);
	const answer = (spot: Spot, value: "accepted" | "rejected") => {
		setAnswers({ ...answers, [spot]: value });
		const next = left[left.indexOf(spot) + 1] ?? left.find((each) => each !== spot);
		if (!open || spot !== at) return;
		if (next) show(next);
		else setOpen(false);
	};
	const proposal = (spot: Spot): Proposal | undefined =>
		answers[spot] === undefined
			? {
					onReject: () => answer(spot, "rejected"),
					onAccept: () => answer(spot, "accepted"),
					onOpen: () => show(spot),
					open: open && at === spot,
				}
			: undefined;
	return { anchors, answers, at, open, setOpen, left, step, answer, proposal };
}
type DemoProposals = ReturnType<typeof useDemoProposals>;

/** 편집 화면 오른쪽의 글 설정 패널(따로 여닫는다). 제안이 걸린 칸에 비교와 `거절 | 수락`이 서고, 고리를 누르면 왼쪽에 제안 창이 뜬다. */
function SettingsPanel({ proposals, onClose }: { proposals: DemoProposals; onClose: () => void }) {
	const summary = proposals.proposal("summary");
	const tags = proposals.proposal("tags");
	return (
		<FloatingPanel title="글 설정" onClose={onClose}>
			<div className="flex flex-col gap-4">
				<Field label="주소">
					<Input defaultValue="api-key" />
				</Field>
				<div ref={proposals.anchors.summary}>
					<Field label="요약" proposal={summary}>
						<Textarea
							rows={3}
							value={DEMO_SUMMARY.value}
							onChange={() => {}}
							diff={summary ? DEMO_SUMMARY.diff : undefined}
						/>
					</Field>
				</div>
				<div ref={proposals.anchors.tags}>
					<Field label="태그" proposal={tags}>
						<MultiSelect
							aria-label="태그"
							options={[
								{ value: "review", label: "리뷰" },
								{ value: "translate", label: "번역" },
								{ value: "security", label: "보안" },
							]}
							value={["review", "translate", ...(proposals.answers.tags === "rejected" ? [] : ["security"])]}
							added={tags ? ["security"] : []}
							onValueChange={() => {}}
						/>
					</Field>
				</div>
				<Field label="폴더">
					<Select
						aria-label="폴더"
						defaultValue="guide"
						options={[
							{ value: "guide", label: "안내" },
							{ value: "news", label: "소식" },
						]}
					/>
				</Field>
				<Field label="글쓴이">
					<Input defaultValue="정유나" />
				</Field>
				<Field label="SEO 제목">
					<Input defaultValue="Monti에서 API 키 넣는 법" />
				</Field>
				<Switch label="목록에 숨기기" />
			</div>
		</FloatingPanel>
	);
}

/** 가운데 본문 칸: 제목, 문단들, 그리고 본문 속 AI 제안(`SuggestedText`). */
function EditorCanvas({ proposals }: { proposals: DemoProposals }) {
	const body = proposals.proposal("body");
	return (
		<main className="min-w-0 flex-1 overflow-y-auto">
			<article className="mx-auto flex max-w-170 flex-col gap-5 px-8 py-8 text-type-body leading-relaxed">
				<h1 className="m-0 font-bold text-type-title">API 키 넣기</h1>
				<p className="m-0 text-ink-soft">API 키를 만들고 사이트에 넣는 길을 차례로 적는다.</p>
				<h2 className="m-0 text-type-heading">키 만들기</h2>
				<div ref={proposals.anchors.body}>
					설정의 관리자 탭에서{" "}
					{body?.onOpen ? (
						<SuggestedText number={1} before="키를" text="새 키를" active={body.open} onOpen={body.onOpen} />
					) : proposals.answers.body === "accepted" ? (
						"새 키를"
					) : (
						"키를"
					)}{" "}
					만든다. 키 이름은 쓰는 곳을 알아볼 수 있게 짓는다. 만든 키는 이 화면을 닫으면 다시 볼 수 없으니, 바로 사이트의
					환경 변수에 넣어 둔다.
				</div>
				<p className="m-0">
					키는 쓰기 권한까지 가진다. 저장소에 올리지 않고, 새어 나갔다고 생각되면 곧바로 지우고 새로 만든다.
				</p>
				<h2 className="m-0 text-type-heading">사이트에 넣기</h2>
				<p className="m-0">
					환경 변수 이름은 <code className="rounded-mark bg-fill px-1 font-mono text-type-control">MONTI_API_KEY</code>
					이다. 배포한 뒤에는 사이트를 다시 시작해야 새 키를 읽는다.
				</p>
			</article>
		</main>
	);
}

/** 켜고 끄는 원형 알약 토글 버튼(`글 설정`). 목록 헤더의 원형 알약과 같은 높이(32px)·톤이다. */
function PanelToggle({
	pressed,
	label,
	onClick,
	children,
}: {
	pressed: boolean;
	label: string;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<Tooltip label={label}>
			<button
				type="button"
				aria-label={label}
				aria-pressed={pressed}
				onClick={onClick}
				className={`state-layer inline-flex size-7.5 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-fill text-ink-soft outline-none hover:text-ink aria-pressed:bg-selected aria-pressed:text-ink [&_svg]:size-3.5 ${focusRing}`}
			>
				{children}
			</button>
		</Tooltip>
	);
}

function EditorScreen() {
	const ai = useAi(true);
	const [settings, setSettings] = useState(true);
	const proposals = useDemoProposals(() => {
		ai.close();
		setSettings(true);
	});
	return (
		<Workspace ai={ai}>
			<div className="flex min-h-0 flex-1 flex-col px-2 pt-2">
				<div className="flex min-h-0 flex-1 gap-2">
					<div
						data-monti-surface="block"
						className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
					>
						<EditorTopbar
							onBack={() => {}}
							title="API 키 넣기"
							meta={<StatusDot status="changed" />}
							actions={
								<>
									<span className="me-1 text-ink-soft text-type-caption">저장됨</span>
									<Tooltip label="미리보기">
										<Button variant="secondary" iconOnly aria-label="미리보기">
											<Icon icon={Eye} />
										</Button>
									</Tooltip>
									<PanelToggle label="글 설정" pressed={settings} onClick={() => setSettings((on) => !on)}>
										<Icon icon={PanelRight} />
									</PanelToggle>
									<SplitButton
										menuLabel="발행 방법 더 보기"
										menu={
											<>
												<MenuItem>초안 되돌리기</MenuItem>
												<MenuItem>충돌 비교 보기</MenuItem>
											</>
										}
									>
										발행하기
									</SplitButton>
								</>
							}
						/>
						<div className="flex min-h-0 flex-1 overflow-hidden">
							<EditorCanvas proposals={proposals} />
						</div>
					</div>
					{settings ? <SettingsPanel proposals={proposals} onClose={() => setSettings(false)} /> : null}
				</div>
				<StatusBar assistant={<Launcher ai={ai} badgeCount={proposals.left.length} />} />
				<SuggestionCard
					open={proposals.open && (settings || proposals.at === "body")}
					onOpenChange={proposals.setOpen}
					anchor={proposals.anchors[proposals.at]}
					side={proposals.at === "body" ? "bottom" : "left"}
					proposalId={proposals.at}
					index={proposals.left.indexOf(proposals.at) + 1}
					total={proposals.left.length}
					onPrevious={() => proposals.step(-1)}
					onNext={() => proposals.step(1)}
					onReject={() => proposals.answer(proposals.at, "rejected")}
					onAccept={() => proposals.answer(proposals.at, "accepted")}
					onFollowUp={() => {}}
				/>
			</div>
		</Workspace>
	);
}

const AGENT_STARTERS = [
	{ icon: FilePenLine, label: "새 글 초안 잡기" },
	{ icon: BookOpen, label: "쓰다 만 초안 이어 쓰기" },
	{ icon: Languages, label: "미번역 글 한꺼번에 옮기기" },
] as const;

function AgentScreen() {
	return (
		<WorkspaceShell>
			<PageShell sidebar={<DemoSidebar active="agent" />} header={<PageHeader title="에이전트" />}>
				<div className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-155 flex-col items-center justify-center gap-5 py-8">
					<div className="flex flex-col items-center gap-2 text-center">
						<MontiMotion variant="logo" state="idle" size="lg" />
						<h2 className="m-0 mt-1 text-type-heading">무엇을 함께 작업할까요?</h2>
					</div>
					<div className="w-full">
						<DemoChatInput />
					</div>
					<div className="flex flex-wrap items-center justify-center gap-2">
						{AGENT_STARTERS.map((starter) => (
							<Button key={starter.label} variant="secondary" size="sm">
								<Icon icon={starter.icon} size="sm" />
								{starter.label}
							</Button>
						))}
					</div>
				</div>
			</PageShell>
		</WorkspaceShell>
	);
}

export const ListLight: StoryObj = { name: "목록 · 밝게", render: ListScreen, globals: { theme: "light" } };
export const ListDark: StoryObj = { name: "목록 · 어둡게", render: ListScreen, globals: { theme: "dark" } };
export const AgentLight: StoryObj = { name: "에이전트 · 밝게", render: AgentScreen, globals: { theme: "light" } };
export const AgentDark: StoryObj = { name: "에이전트 · 어둡게", render: AgentScreen, globals: { theme: "dark" } };
export const SettingsLight: StoryObj = { name: "설정 · 밝게", render: SettingsScreen, globals: { theme: "light" } };
export const SettingsDark: StoryObj = { name: "설정 · 어둡게", render: SettingsScreen, globals: { theme: "dark" } };
export const EditorLight: StoryObj = { name: "에디터 · 밝게", render: EditorScreen, globals: { theme: "light" } };
export const EditorDark: StoryObj = { name: "에디터 · 어둡게", render: EditorScreen, globals: { theme: "dark" } };
