import {
	Button,
	Checkbox,
	Field,
	Icon,
	Input,
	MenuItem,
	type PublishStatus,
	Select,
	SplitButton,
	StatusDot,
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
} from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowDown, ChevronDown, Ellipsis, Eye, Folder, PanelRight, Paperclip, Plus, SquarePen } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AiChatPanel } from "./ai-chat-panel.tsx";
import { BulkActionBar } from "./bulk-action-bar.tsx";
import { ChatInput } from "./chat-input.tsx";
import { EditorTopbar } from "./editor-topbar.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { InlineDiff } from "./inline-diff.tsx";
import { focusRing } from "./lib/focus-ring.ts";
import { LocaleBadge } from "./locale-badge.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { SearchInput } from "./search-input.tsx";
import { DemoBulkActions, DemoConversation, DemoSidebar } from "./stories/demo.tsx";
import { Tooltip } from "./tooltip.tsx";

// 시안(목록 · 설정 · 편집)을 부품만으로 다시 세운 화면 미리보기. 다홍과 중립색의 실제 균형을 밝은/어두운 테마에서 본다.
// 화면 하나가 문서 쪽을 덮지 않게 문서(--docs)에서는 뺀다. 목록은 shared-ui Table로 서고, 체크박스로 줄을 고른다.
// 바깥 틀은 언제나 [왼쪽 작업 칸] + [오른쪽 Monti AI 칸(열렸을 때)]이다. 편집 화면은 목록 사이드바 없이 작업 칸을 다 쓰고,
// 그 안에서 [본문] + [글 설정]이 서며, Monti AI를 열면 둘 다 왼쪽으로 밀린다.
const meta: Meta = { title: "화면 미리보기", tags: ["!autodocs"], parameters: { layout: "fullscreen" } };
export default meta;

type Row = {
	title: string;
	slug: string;
	tags: string;
	author: string;
	/** 언어마다의 발행 상태(KO · EN · JA · DE를 쓰는 사이트). */
	locales: { code: string; status: PublishStatus }[];
	date: string;
};

const ROWS: Row[] = [
	{
		title: "API 키 넣기",
		slug: "post-11",
		tags: "리뷰, 번역",
		author: "정유나",
		locales: [
			{ code: "KO", status: "changed" },
			{ code: "EN", status: "published" },
			{ code: "JA", status: "draft" },
		],
		date: "08. 15",
	},
	{
		title: "휴지통에서 되살리기",
		slug: "post-12",
		tags: "기술, 사진",
		author: "Alex Kim",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "EN", status: "published" },
		],
		date: "08. 06",
	},
	{
		title: "본문 블록 둘러보기",
		slug: "post-13",
		tags: "디자인, 메모",
		author: "김하늘",
		locales: [{ code: "KO", status: "draft" }],
		date: "07. 28",
	},
	{
		title: "코드 블록 쓰기",
		slug: "post-14",
		tags: "번역, 안내",
		author: "이도윤",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "EN", status: "published" },
			{ code: "JA", status: "published" },
			{ code: "DE", status: "published" },
		],
		date: "07. 19",
	},
	{
		title: "표 넣기",
		slug: "post-15",
		tags: "사진, 소식",
		author: "박서연",
		locales: [
			{ code: "KO", status: "changed" },
			{ code: "DE", status: "changed" },
		],
		date: "07. 10",
	},
	{
		title: "각주 달기",
		slug: "post-16",
		tags: "메모, 리뷰",
		author: "최민준",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "EN", status: "changed" },
			{ code: "JA", status: "published" },
		],
		date: "07. 01",
	},
	{
		title: "그림과 캡션",
		slug: "post-17",
		tags: "안내, 기술",
		author: "정유나",
		locales: [
			{ code: "KO", status: "draft" },
			{ code: "EN", status: "draft" },
		],
		date: "06. 22",
	},
	{
		title: "인용과 구분선",
		slug: "post-18",
		tags: "소식, 디자인",
		author: "Alex Kim",
		locales: [{ code: "KO", status: "published" }],
		date: "06. 13",
	},
	{
		title: "초안과 발행본",
		slug: "post-19",
		tags: "리뷰, 번역",
		author: "김하늘",
		locales: [
			{ code: "KO", status: "changed" },
			{ code: "EN", status: "published" },
		],
		date: "06. 04",
	},
	{
		title: "바뀐 글 다시 발행하기",
		slug: "post-20",
		tags: "기술, 사진",
		author: "이도윤",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "JA", status: "published" },
		],
		date: "05. 26",
	},
	{
		title: "언어별 주소",
		slug: "post-21",
		tags: "디자인, 메모",
		author: "박서연",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "JA", status: "draft" },
		],
		date: "05. 17",
	},
	{
		title: "여러 글 옮기기",
		slug: "post-22",
		tags: "번역, 안내",
		author: "최민준",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "EN", status: "published" },
			{ code: "JA", status: "published" },
			{ code: "DE", status: "draft" },
		],
		date: "05. 08",
	},
	{
		title: "템플릿으로 시작하기",
		slug: "post-23",
		tags: "사진, 소식",
		author: "정유나",
		locales: [{ code: "KO", status: "changed" }],
		date: "04. 29",
	},
	{
		title: "빠른 길잡이",
		slug: "post-24",
		tags: "메모, 리뷰",
		author: "Alex Kim",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "EN", status: "published" },
		],
		date: "04. 20",
	},
	{
		title: "자주 묻는 것",
		slug: "post-25",
		tags: "안내, 기술",
		author: "김하늘",
		locales: [
			{ code: "KO", status: "draft" },
			{ code: "EN", status: "draft" },
		],
		date: "04. 11",
	},
	{
		title: "다음 판에서 바뀌는 것",
		slug: "post-26",
		tags: "소식, 메모",
		author: "이도윤",
		locales: [
			{ code: "KO", status: "published" },
			{ code: "DE", status: "changed" },
		],
		date: "04. 02",
	},
];

/** 처음부터 골라 둔 글(일괄 작업 막대가 함께 보이게). */
const PICKED = ["post-14", "post-15", "post-17"];

/** 가리키거나 고른 줄에서만 보이는 것(주소 · 더보기). */
const ON_ROW = "invisible in-data-[state=selected]:visible in-[[data-slot=table-row]:hover]:visible";

function PostRow({ row, picked, onPick }: { row: Row; picked: boolean; onPick: (on: boolean) => void }) {
	return (
		<TableRow selected={picked}>
			<TableCell compact>
				<Checkbox aria-label={`${row.title} 고르기`} checked={picked} onCheckedChange={onPick} />
			</TableCell>
			<TableCell grow>
				<span className="flex min-w-0 items-center gap-2">
					<strong className="truncate font-semibold">{row.title}</strong>
					<span className={`text-muted ${ON_ROW}`}>{row.slug}</span>
				</span>
			</TableCell>
			<TableCell>{row.tags}</TableCell>
			<TableCell>{row.author}</TableCell>
			<TableCell>
				<LocaleBadge locales={row.locales} />
			</TableCell>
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

/** 화면 바깥 틀: 왼쪽 작업 칸(목록 · 설정 · 편집)과, 열려 있으면 오른쪽 끝에 붙는 Monti AI 칸. AI 칸은 화면을 옮겨도 그대로 남는다. */
function Workspace({ ai, children }: { ai: { open: boolean; close: () => void }; children: ReactNode }) {
	return (
		<div className="flex h-screen min-h-190 bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
			{ai.open ? (
				<div className="h-full flex-none py-3 pe-3">
					<DemoAiPanel onClose={ai.close} />
				</div>
			) : null}
		</div>
	);
}

/** 오른쪽 끝 Monti AI 대화 패널. */
function DemoAiPanel({ onClose }: { onClose: () => void }) {
	return (
		<AiChatPanel
			title="«API 키 넣기» 요약 다듬기"
			onClose={onClose}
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

/** Monti AI를 여닫는 눈 알약. 곁의 주요 버튼(36px)과 같은 높이다. */
function Launcher({ ai, badgeCount }: { ai: { open: boolean; toggle: () => void }; badgeCount?: number }) {
	return (
		<Tooltip label="Monti AI · ⌘J">
			<MontiLauncher
				size="lg"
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

/** 사이드바와 본문 칸. 사이드바는 화면 높이를 다 쓰고, 본문은 제 안에서 스크롤한다. */
function Shell({ active, children }: { active: "posts" | "settings"; children: ReactNode }) {
	return (
		<div className="flex h-full gap-3 p-3">
			<DemoSidebar active={active} />
			<main className="relative flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pt-6">{children}</main>
		</div>
	);
}

function PageHead({ title, children }: { title: ReactNode; children: ReactNode }) {
	return (
		<header className="flex items-center justify-between gap-4">
			<h1 className="m-0 flex items-baseline gap-3 text-type-title">{title}</h1>
			<div className="flex items-center gap-3">{children}</div>
		</header>
	);
}

function ListScreen() {
	const ai = useAi(false);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(PICKED));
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
			<Shell active="posts">
				<PageHead
					title={
						<>
							글 <span className="text-muted text-type-body">16편</span>
						</>
					}
				>
					<div className="w-60">
						<SearchInput size="lg" value={query} onValueChange={setQuery} placeholder="제목 · 주소로 찾기" />
					</div>
					<SplitButton menuLabel="더 많은 만들기 방법" menu={<MenuItem>템플릿으로 시작하기</MenuItem>}>
						<Icon icon={Plus} />새 글
					</SplitButton>
					<Divider />
					<Launcher ai={ai} badgeCount={1} />
				</PageHead>
				<div className="pb-14">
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
								<TableHead grow>제목</TableHead>
								<TableHead>태그</TableHead>
								<TableHead>글쓴이</TableHead>
								<TableHead>언어</TableHead>
								<TableHead>
									<span className="inline-flex items-center gap-1">
										<Icon icon={ArrowDown} size="sm" />
										수정한 날
									</span>
								</TableHead>
								<TableHead compact>
									<Button variant="quiet" size="sm" iconOnly aria-label="열 더하기">
										<Icon icon={Plus} />
									</Button>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{["소식", "안내"].map((name) => (
								<TableRow key={name}>
									<TableCell compact />
									<TableCell colSpan={6}>
										<strong className="flex items-center gap-2 font-semibold">
											<Icon icon={Folder} />
											{name}
										</strong>
									</TableCell>
								</TableRow>
							))}
							{ROWS.map((row) => (
								<PostRow key={row.slug} row={row} picked={picked.has(row.slug)} onPick={(on) => pick(row.slug, on)} />
							))}
						</TableBody>
					</Table>
				</div>
				<footer className="flex items-center gap-3 pb-6 text-label text-type-label">
					<span>1–16 / 16편</span>
					<Button variant="quiet" size="sm">
						25개씩 <Icon icon={ChevronDown} size="sm" />
					</Button>
				</footer>
				<div className="pointer-events-none sticky bottom-6 -mt-14 flex justify-center *:pointer-events-auto">
					<BulkActionBar count={picked.size} onClear={() => setPicked(new Set())}>
						<DemoBulkActions />
					</BulkActionBar>
				</div>
			</Shell>
		</Workspace>
	);
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="m-0 text-type-heading">{title}</h2>
			{children}
		</section>
	);
}

function SettingsScreen() {
	const ai = useAi(false);
	return (
		<Workspace ai={ai}>
			<Shell active="settings">
				<PageHead title="설정">
					<span className="text-muted text-type-body">변경 사항 1</span>
					<Button variant="quiet">모두 되돌리기</Button>
					<Button variant="primary" size="lg">
						저장하고 적용
					</Button>
					<Divider />
					<Launcher ai={ai} />
				</PageHead>
				<Tabs defaultValue="site">
					<TabList>
						<Tab value="site">사이트</Tab>
						<Tab value="locale">언어</Tab>
						<Tab value="collection">컬렉션</Tab>
						<Tab value="admin">관리자</Tab>
					</TabList>
				</Tabs>
				<div className="flex max-w-160 flex-col gap-8 pt-4">
					<Section title="이름">
						<Field label="사이트 이름">
							<Input size="lg" ai defaultValue="example.dev" />
						</Field>
					</Section>
					<Section title="글 쓰는 방식">
						<Field label="말투와 규칙">
							<Textarea
								rows={4}
								defaultValue={
									"'~다'체로 쓴다. 한 문장은 짧게, 영어 낱말은 꼭 필요할 때만.\n코드 이름과 제품 이름은 옮기지 않고 그대로 둔다."
								}
							/>
						</Field>
					</Section>
					<Section title="공개 주소">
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
					</Section>
				</div>
			</Shell>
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
		<main className="min-w-0 flex-1 overflow-y-auto rounded-2xl">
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
 * shared-ui Button은 눌린 모양을 두지 않으므로 같은 높이(36px) · 모서리 · 글자로 손수 짓는다.
 */
function PanelToggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<button
			type="button"
			aria-pressed={pressed}
			onClick={onClick}
			className={`inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-3.5 font-sans font-semibold text-ink text-type-body outline-none transition-colors hover:bg-hover aria-pressed:bg-selected aria-pressed:text-ink [&_svg]:size-4 ${focusRing}`}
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
			<EditorTopbar
				onBack={() => {}}
				title="API 키 넣기"
				meta={<StatusDot status="changed" />}
				actions={
					<>
						<span className="text-muted text-type-caption">저장됨</span>
						<Button variant="quiet" size="lg">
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
			<div className="flex min-h-0 flex-1 gap-3 p-3">
				<EditorCanvas />
				{settings ? <SettingsPanel onClose={() => setSettings(false)} /> : null}
			</div>
		</Workspace>
	);
}

export const ListLight: StoryObj = { name: "목록 · 밝게", render: ListScreen, globals: { theme: "light" } };
export const ListDark: StoryObj = { name: "목록 · 어둡게", render: ListScreen, globals: { theme: "dark" } };
export const SettingsLight: StoryObj = { name: "설정 · 밝게", render: SettingsScreen, globals: { theme: "light" } };
export const SettingsDark: StoryObj = { name: "설정 · 어둡게", render: SettingsScreen, globals: { theme: "dark" } };
export const EditorLight: StoryObj = { name: "에디터 · 밝게", render: EditorScreen, globals: { theme: "light" } };
export const EditorDark: StoryObj = { name: "에디터 · 어둡게", render: EditorScreen, globals: { theme: "dark" } };
