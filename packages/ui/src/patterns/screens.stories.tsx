import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	ArrowDown,
	BookOpen,
	ChevronDown,
	ChevronRight,
	Ellipsis,
	Eye,
	FilePenLine,
	Folder,
	Languages,
	LayoutGrid,
	List,
	PanelRight,
	Paperclip,
	Plus,
	Rows3,
	Search,
	SlidersHorizontal,
	SquarePen,
	X,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import {
	Button,
	Checkbox,
	Field,
	Icon,
	Input,
	Menu,
	MenuItem,
	MontiMotion,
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
import { DemoBulkActions, DemoConversation, DemoSidebar } from "../stories/demo.tsx";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { BulkActionBar } from "./bulk-action-bar.tsx";
import { ChatInput } from "./chat-input.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { InlineDiff } from "./inline-diff.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { PageFooter, PageHeader, PageSection, PageShell, WorkspaceShell } from "./page-shell.tsx";
import { Tooltip } from "./tooltip.tsx";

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
		<TableRow selected={picked}>
			<TableCell compact>
				<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
			</TableCell>
			<TableCell>
				<StatusDot status={row.status} />
			</TableCell>
			<TableCell grow>
				<span className="flex min-w-0 items-center gap-2">
					<strong className={muted ? "truncate font-medium text-label" : "truncate font-semibold"}>{row.title}</strong>
					{row.fallbackLocale ? (
						<span className="shrink-0 rounded-xs bg-chip px-1.5 py-0.5 font-mono text-muted text-type-caption">
							{row.fallbackLocale}
						</span>
					) : null}
					<span className={`font-mono text-muted text-type-caption ${ON_ROW}`}>{row.slug}</span>
				</span>
			</TableCell>
			<TableCell>{row.tags}</TableCell>
			<TableCell>
				<span className="tabular-nums">{row.date}</span>
			</TableCell>
			<TableCell compact>
				<span className={ON_ROW}>
					<Button variant="quiet" size="sm" iconOnly aria-label="더보기">
						<Icon icon={Ellipsis} />
					</Button>
				</span>
			</TableCell>
		</TableRow>
	);
}

/** 화면 바깥 틀: 왼쪽 작업 칸(목록 · 설정 · 편집)과, 열려 있으면 오른쪽 끝에 붙는 Monti AI 칸. */
function Workspace({ ai, children }: { ai: { open: boolean; close: () => void }; children: ReactNode }) {
	return <WorkspaceShell aiPanel={ai.open ? <DemoAiPanel onClose={ai.close} /> : undefined}>{children}</WorkspaceShell>;
}

/** 오른쪽 아래에 뜨는 컴팩트 Monti AI 플로팅 채팅 창. */
function DemoAiPanel({ onClose }: { onClose: () => void }) {
	return (
		<AiChatPanel
			title="«API 키 넣기» 요약 다듬기"
			onClose={onClose}
			onExpand={() => {}}
			thinking
			headerActions={
				<Button variant="quiet" size="sm" iconOnly aria-label="새 대화">
					<Icon icon={SquarePen} />
				</Button>
			}
			footer={
				<ChatInput
					onSubmit={() => {}}
					streaming
					toolbar={
						<Button variant="quiet" size="sm" iconOnly aria-label="파일 붙이기">
							<Icon icon={Paperclip} />
						</Button>
					}
				/>
			}
		>
			<DemoConversation />
		</AiChatPanel>
	);
}

/** Monti AI를 여닫는 눈 알약. 곁의 주요 버튼(32px)과 짝을 맞춘다. */
function Launcher({ ai, badgeCount }: { ai: { open: boolean; toggle: () => void }; badgeCount?: number }) {
	return (
		<Tooltip label="Monti AI · ⌘J">
			<MontiLauncher
				size="md"
				state={ai.open ? "thinking" : "idle"}
				badgeCount={badgeCount}
				active={ai.open}
				onClick={ai.toggle}
			/>
		</Tooltip>
	);
}

/** 머리 줄 끝, 주요 버튼과 Monti 알약 사이의 세로 선. */
function Divider() {
	return <span aria-hidden="true" className="h-4.5 w-px flex-none bg-border" />;
}

function useAi(start: boolean) {
	const [open, setOpen] = useState(start);
	return { open, toggle: () => setOpen((on) => !on), close: () => setOpen(false) };
}

/** 안 A (Finder / Apple Notes 문서 시트형) 폴더 실루엣 타일. */
function FolderSheetTile({ name, count }: { name: string; count: number }) {
	return (
		<button
			type="button"
			className={`group/tile flex cursor-pointer flex-col items-start gap-2 rounded-xl p-1 text-start outline-none transition-colors ${focusRing}`}
		>
			<div className="flex aspect-4/3 w-full items-center justify-center rounded-xl bg-hover/60 transition-colors group-hover/tile:bg-hover">
				<svg aria-hidden="true" viewBox="0 0 88 68" className="h-16 w-20">
					<path
						d="M8 14C8 10.686 10.686 8 14 8H33.5C35.8 8 37.9 9.2 39.1 11.2L41.8 15.6C42.5 16.8 43.8 17.5 45.2 17.5H74C77.314 17.5 80 20.186 80 23.5V54C80 57.314 77.314 60 74 60H14C10.686 60 8 57.314 8 54V14Z"
						className="fill-border"
					/>
					<rect
						x="8"
						y="21"
						width="72"
						height="39"
						rx="7"
						className="fill-button transition-colors group-hover/tile:fill-button-hover"
					/>
				</svg>
			</div>
			<div className="flex w-full min-w-0 flex-col gap-0.5 px-1">
				<strong className="truncate font-semibold text-ink text-type-menu">{name}</strong>
				<span className="text-muted text-type-caption tabular-nums">{count}편</span>
			</div>
		</button>
	);
}

/** 안 A (Finder / Apple Notes 문서 시트형) 4:3 종이 시트 미리보기 + 바깥 제목/상태. */
function PostSheetTile({ row, picked, onPick }: { row: Row; picked: boolean; onPick: (on: boolean) => void }) {
	const muted = row.status === "untranslated";
	const excerpt = row.excerpt ?? DEFAULT_EXCERPT;
	return (
		<div data-state={picked ? "selected" : undefined} className="group/tile flex flex-col gap-2 rounded-xl p-1">
			<div className="relative aspect-4/3 w-full overflow-hidden rounded-xl border border-border bg-surface-1 p-3.5 transition-all group-hover/tile:border-control-ring group-data-[state=selected]/tile:border-ink group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-ink/15">
				<div className="flex flex-col gap-1.5">
					<div className="line-clamp-1 font-semibold text-[11px] text-ink leading-snug">{row.title}</div>
					<p className="m-0 line-clamp-4 text-[10.5px] text-muted leading-relaxed">{excerpt}</p>
				</div>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-surface-1 to-transparent"
				/>
				<span className="invisible absolute end-2 top-2 group-hover/tile:visible group-data-[state=selected]/tile:visible">
					<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
				</span>
			</div>
			<div className="flex min-w-0 flex-col gap-1 px-1">
				<div className="flex items-center gap-1.5">
					<strong
						className={
							muted
								? "truncate font-medium text-label text-type-menu"
								: "truncate font-semibold text-ink text-type-menu"
						}
					>
						{row.title}
					</strong>
					{row.fallbackLocale ? (
						<span className="shrink-0 rounded-xs bg-chip px-1 py-0.5 font-mono text-muted text-type-caption">
							{row.fallbackLocale}
						</span>
					) : null}
				</div>
				<div className="flex items-center justify-between gap-2 text-type-caption">
					<StatusDot status={row.status} />
					<span className="text-muted tabular-nums">{row.date}</span>
				</div>
			</div>
		</div>
	);
}

/** 안 B (Craft / Notion 매거진 갤러리 카드형) 넓은 발췌 + 태그 칩 카드. */
function PostGalleryCard({ row, picked, onPick }: { row: Row; picked: boolean; onPick: (on: boolean) => void }) {
	const muted = row.status === "untranslated";
	const excerpt = row.excerpt ?? DEFAULT_EXCERPT;
	const tags = row.tags.split(", ").filter(Boolean);
	return (
		<article
			data-state={picked ? "selected" : undefined}
			className="group/card relative flex flex-col gap-3 rounded-2xl border border-border bg-surface-1 p-5 transition-colors hover:border-control-ring hover:bg-hover/40 data-[state=selected]:border-ink data-[state=selected]:bg-selected/50"
		>
			<div className="flex items-center justify-between gap-2">
				<StatusDot status={row.status} />
				<div className="flex items-center gap-2">
					<span className="text-muted text-type-caption tabular-nums">{row.date}</span>
					<span className="invisible group-hover/card:visible group-data-[state=selected]/card:visible">
						<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
					</span>
				</div>
			</div>
			<div className="flex flex-col gap-1.5">
				<div className="flex items-center gap-1.5">
					<h3
						className={
							muted
								? "m-0 truncate font-medium text-label text-type-heading"
								: "m-0 truncate font-semibold text-ink text-type-heading"
						}
					>
						{row.title}
					</h3>
					{row.fallbackLocale ? (
						<span className="shrink-0 rounded-xs bg-chip px-1.5 py-0.5 font-mono text-muted text-type-caption">
							{row.fallbackLocale}
						</span>
					) : null}
				</div>
				<p className="m-0 line-clamp-3 text-label text-type-menu leading-relaxed">{excerpt}</p>
			</div>
			<div className="mt-auto flex items-center justify-between gap-2 pt-1">
				<div className="flex flex-wrap items-center gap-1.5">
					{tags.map((tag) => (
						<span key={tag} className="rounded-full bg-chip px-2.5 py-0.5 text-label text-type-caption">
							{tag}
						</span>
					))}
				</div>
				<span className="invisible group-hover/card:visible group-data-[state=selected]/card:visible">
					<Button variant="quiet" size="xs" iconOnly aria-label="더보기">
						<Icon icon={Ellipsis} size="sm" />
					</Button>
				</span>
			</div>
		</article>
	);
}

const LOCALE_LABELS: Record<string, string> = { ko: "한국어", en: "English", ja: "日本語" };

/** Monti 헤더 툴바 알약: Button(secondary)과 같은 평면 톤(bg-button · 그림자·테두리 없음). */
const PILL_SURFACE = "rounded-full bg-button transition-colors";

function ListScreen() {
	const ai = useAi(false);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(PICKED));
	const [locale, setLocale] = useState("ko");
	const [view, setView] = useState<"list" | "sheet" | "gallery">("list");
	const [searchOpen, setSearchOpen] = useState(false);
	const [query, setQuery] = useState("");
	const pick = (slug: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(slug);
			else next.delete(slug);
			return next;
		});
	const all = picked.size === ROWS.length;
	return (
		<Workspace ai={ai}>
			<PageShell
				sidebar={<DemoSidebar active="posts" />}
				header={
					<PageHeader
						title="글"
						meta="16편"
						actions={
							<div className="flex items-center gap-2">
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
									className={`m-0 inline-flex h-8 items-center gap-0.5 border-0 p-0.5 ${PILL_SURFACE}`}
								>
									<Tooltip label="목록 보기">
										<button
											type="button"
											aria-label="목록 보기"
											aria-pressed={view === "list"}
											onClick={() => setView("list")}
											className={`inline-flex h-full w-8 cursor-pointer items-center justify-center rounded-full text-label transition-colors hover:text-ink aria-pressed:bg-segment-active aria-pressed:text-ink ${focusRing}`}
										>
											<Icon icon={List} size="sm" />
										</button>
									</Tooltip>
									<Tooltip label="시트 보기 (안 A)">
										<button
											type="button"
											aria-label="시트 보기 (안 A)"
											aria-pressed={view === "sheet"}
											onClick={() => setView("sheet")}
											className={`inline-flex h-full w-8 cursor-pointer items-center justify-center rounded-full text-label transition-colors hover:text-ink aria-pressed:bg-segment-active aria-pressed:text-ink ${focusRing}`}
										>
											<Icon icon={LayoutGrid} size="sm" />
										</button>
									</Tooltip>
									<Tooltip label="카드 보기 (안 B)">
										<button
											type="button"
											aria-label="카드 보기 (안 B)"
											aria-pressed={view === "gallery"}
											onClick={() => setView("gallery")}
											className={`inline-flex h-full w-8 cursor-pointer items-center justify-center rounded-full text-label transition-colors hover:text-ink aria-pressed:bg-segment-active aria-pressed:text-ink ${focusRing}`}
										>
											<Icon icon={Rows3} size="sm" />
										</button>
									</Tooltip>
								</fieldset>
								<Tooltip label="새 글">
									<Button variant="secondary" iconOnly aria-label="새 글">
										<Icon icon={Plus} />
									</Button>
								</Tooltip>
								{searchOpen || query ? (
									<div
										className={`flex h-8 w-52 items-center gap-1.5 ps-3 pe-1.5 text-label focus-within:outline-2 focus-within:outline-focus focus-within:outline-solid focus-within:outline-offset-2 ${PILL_SURFACE}`}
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
											className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink text-type-menu outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
										/>
										<button
											type="button"
											aria-label="검색 닫기"
											onClick={() => {
												setQuery("");
												setSearchOpen(false);
											}}
											className="inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-full text-label hover:bg-button-hover hover:text-ink"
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
						trailing={<Launcher ai={ai} badgeCount={1} />}
					/>
				}
				footer={
					<PageFooter
						start={
							<>
								<span>1–16 / 16편</span>
								<Button variant="quiet" size="sm">
									25개씩 <Icon icon={ChevronDown} size="sm" />
								</Button>
							</>
						}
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
						<FolderSheetTile name="소식" count={4} />
						<FolderSheetTile name="안내" count={4} />
						{ROWS.map((row) => (
							<PostSheetTile
								key={row.slug}
								row={row}
								picked={picked.has(row.slug)}
								onPick={(on) => pick(row.slug, on)}
							/>
						))}
					</div>
				) : view === "gallery" ? (
					<div className="flex flex-col gap-6 pt-1">
						<div className="flex flex-wrap items-center gap-2.5">
							{[
								{ name: "소식", count: 4 },
								{ name: "안내", count: 4 },
							].map((folder) => (
								<button
									key={folder.name}
									type="button"
									className={`inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-1 py-1.5 ps-3.5 pe-3 text-type-menu transition-colors hover:border-control-ring hover:bg-hover ${focusRing}`}
								>
									<Icon icon={Folder} size="sm" />
									<strong className="font-semibold text-ink">{folder.name}</strong>
									<span className="text-muted text-type-caption tabular-nums">{folder.count}</span>
									<Icon icon={ChevronRight} size="sm" />
								</button>
							))}
						</div>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
							{ROWS.map((row) => (
								<PostGalleryCard
									key={row.slug}
									row={row}
									picked={picked.has(row.slug)}
									onPick={(on) => pick(row.slug, on)}
								/>
							))}
						</div>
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
										onCheckedChange={(on) => setPicked(new Set(on ? ROWS.map((row) => row.slug) : []))}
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
							{["소식", "안내"].map((name) => (
								<TableRow key={name}>
									<TableCell compact />
									<TableCell />
									<TableCell colSpan={3}>
										<strong className="flex items-center gap-2 font-semibold">
											<Icon icon={Folder} />
											{name}
										</strong>
									</TableCell>
									<TableCell compact>
										<span className={ON_ROW}>
											<Button variant="quiet" size="sm" iconOnly aria-label={`${name} 폴더 더보기`}>
												<Icon icon={Ellipsis} />
											</Button>
										</span>
									</TableCell>
								</TableRow>
							))}
							{ROWS.map((row) => (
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
							<>
								<span className="text-muted text-type-menu">변경 사항 1</span>
								<Button variant="quiet">모두 되돌리기</Button>
								<Button variant="primary">저장하고 적용</Button>
							</>
						}
						trailing={<Launcher ai={ai} />}
					/>
				}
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
					<Field label="사이트 이름">
						<Input ai defaultValue="example.dev" />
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
							size="lg"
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

/** 편집 화면 오른쪽의 글 설정 패널(따로 여닫는다). AI가 채운 칸은 값 글자가 AI 색이다. */
function SettingsPanel({ onClose }: { onClose: () => void }) {
	return (
		<FloatingPanel title="글 설정" width="sm" onClose={onClose}>
			<div className="flex flex-col gap-4">
				<Field label="주소">
					<Input defaultValue="api-key" />
				</Field>
				<Field label="요약">
					<Textarea
						ai
						rows={3}
						defaultValue="관리 화면에서 API 키를 넣는 길을 안내한다. 키는 처음 만들 때 한 번만 보인다."
					/>
				</Field>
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
					<Input ai defaultValue="Monti에서 API 키 넣는 법" />
				</Field>
				<Switch label="목록에 숨기기" />
			</div>
		</FloatingPanel>
	);
}

/** 가운데 본문 칸: 제목, 문단들, 그리고 지금 열린 글을 고치려는 AI 제안이 본문 곁에 선다. */
function EditorCanvas() {
	const [diff, setDiff] = useState<"pending" | "applied" | "rejected">("pending");
	return (
		<main className="min-w-0 flex-1 overflow-y-auto">
			<article className="mx-auto flex max-w-170 flex-col gap-5 px-8 py-8 text-type-body leading-relaxed">
				<h1 className="m-0 font-bold text-type-title">API 키 넣기</h1>
				<p className="m-0 text-label">
					관리 화면에서 API 키를 넣는 길을 차근차근 안내한다. 키는 처음 만들 때 한 번만 보인다. 잃어버리면 새로 만든다.
				</p>
				<InlineDiff
					label="요약"
					before={
						"관리 화면에서 API 키를 넣는 길을 차근차근 안내한다.\n키는 처음 만들 때 한 번만 보인다.\n잃어버리면 새로 만든다."
					}
					after={"관리 화면에서 API 키를 넣는 길을 안내한다.\n키는 처음 만들 때 한 번만 보인다."}
					status={diff}
					onApply={() => setDiff("applied")}
					onReject={() => setDiff("rejected")}
				/>
				<h2 className="m-0 text-type-heading">키 만들기</h2>
				<p className="m-0">
					설정의 관리자 탭에서 새 키를 만든다. 키 이름은 쓰는 곳을 알아볼 수 있게 짓는다. 만든 키는 이 화면을 닫으면
					다시 볼 수 없으니, 바로 사이트의 환경 변수에 넣어 둔다.
				</p>
				<p className="m-0">
					키는 쓰기 권한까지 가진다. 저장소에 올리지 않고, 새어 나갔다고 생각되면 곧바로 지우고 새로 만든다.
				</p>
				<h2 className="m-0 text-type-heading">사이트에 넣기</h2>
				<p className="m-0">
					환경 변수 이름은 <code className="rounded-xs bg-chip px-1 font-mono text-type-control">MONTI_API_KEY</code>
					이다. 배포한 뒤에는 사이트를 다시 시작해야 새 키를 읽는다.
				</p>
			</article>
		</main>
	);
}

/**
 * 켜고 끄는 머리 줄 버튼(`글 설정`). 켜진 모양은 중립 채움(selected)이다: 다홍은 주요 실행에만 쓴다.
 * 기초 Button은 눌린 모양을 두지 않으므로 같은 높이(36px) · 모서리 · 글자로 손수 짓는다.
 */
function PanelToggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<button
			type="button"
			aria-pressed={pressed}
			onClick={onClick}
			className={`inline-flex h-8 flex-none cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-3.5 font-sans font-semibold text-ink text-type-control outline-none transition-colors hover:bg-hover aria-pressed:bg-selected aria-pressed:text-ink [&_svg]:size-4 ${focusRing}`}
		>
			{children}
		</button>
	);
}

function EditorScreen() {
	const ai = useAi(true);
	const [settings, setSettings] = useState(true);
	return (
		<Workspace ai={ai}>
			<div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
				<div className="flex min-h-0 flex-1 gap-2">
					<div
						data-monti-level="1"
						className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface-1"
					>
						<EditorTopbar
							onBack={() => {}}
							title="API 키 넣기"
							meta={<StatusDot status="changed" />}
							actions={
								<>
									<span className="text-muted text-type-caption">저장됨</span>
									<Button variant="quiet">
										<Icon icon={Eye} />
										미리보기
									</Button>
									<PanelToggle pressed={settings} onClick={() => setSettings((on) => !on)}>
										<Icon icon={PanelRight} />글 설정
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
									<Divider />
									<Launcher ai={ai} badgeCount={1} />
								</>
							}
						/>
						<div className="flex min-h-0 flex-1 overflow-hidden border-divider border-t">
							<EditorCanvas />
						</div>
					</div>
					{settings ? <SettingsPanel onClose={() => setSettings(false)} /> : null}
				</div>
			</div>
		</Workspace>
	);
}

const AGENT_STARTERS = [
	{
		icon: FilePenLine,
		title: "새 글 초안 잡기",
		description: "주제만 던져 주면 개요와 첫 문단을 함께 써 드려요",
	},
	{
		icon: BookOpen,
		title: "쓰다 만 글 이어 쓰기",
		description: "초안 목록에서 멈춘 글을 찾아 자연스럽게 다듬어요",
	},
	{
		icon: Languages,
		title: "미번역 글 정리하기",
		description: "아직 영문·일문 판이 없는 글을 한꺼번에 옮겨요",
	},
] as const;

function AgentScreen() {
	return (
		<WorkspaceShell>
			<PageShell sidebar={<DemoSidebar active="agent" />} header={<PageHeader title="새 대화" />}>
				<div className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-170 flex-col items-center justify-center gap-6 py-8">
					<div className="flex flex-col items-center gap-2 text-center">
						<MontiMotion variant="logo" state="idle" size="lg" />
						<h2 className="m-0 mt-2 text-type-heading">무엇을 함께 작업할까요?</h2>
						<p className="m-0 text-label text-type-body">
							글 초안 작성부터 교정 · 번역 · 일괄 정리까지 Monti에게 맡겨 보세요.
						</p>
					</div>
					<div className="w-full">
						<ChatInput
							placeholder="어떤 글을 써 볼까요, 아니면 Monti에게 부탁할까요?"
							onSubmit={() => {}}
							toolbar={
								<Button variant="quiet" size="sm" iconOnly aria-label="파일 붙이기">
									<Icon icon={Paperclip} />
								</Button>
							}
						/>
					</div>
					<div className="grid w-full grid-cols-3 gap-3">
						{AGENT_STARTERS.map((starter) => (
							<button
								key={starter.title}
								type="button"
								className={`flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-border bg-surface-2 p-4 text-start transition-colors hover:bg-hover ${focusRing}`}
							>
								<span className="text-label">
									<Icon icon={starter.icon} />
								</span>
								<strong className="font-semibold text-ink text-type-control">{starter.title}</strong>
								<span className="text-muted text-type-caption leading-relaxed">{starter.description}</span>
							</button>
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
