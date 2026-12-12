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
	Tab,
	TabList,
	Tabs,
	Textarea,
} from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowDown, ChevronDown, Ellipsis, Folder, Plus, Search } from "lucide-react";
import type { ReactNode } from "react";
import { BulkActionBar } from "./bulk-action-bar.tsx";
import { LocaleBadge } from "./locale-badge.tsx";
import { DemoBulkActions, DemoSidebar } from "./stories/demo.tsx";

// 시안(목록 · 설정)을 부품만으로 다시 세운 화면 미리보기. 다홍과 중립색의 실제 균형을 밝은/어두운 테마에서 본다.
// 화면 하나가 문서 쪽을 덮지 않게 문서(--docs)에서는 뺀다. 표는 아직 부품이 아니라 여기서만 짠다.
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
	state?: "hover" | "selected";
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
		state: "hover",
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
		state: "selected",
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
		state: "selected",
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
		state: "selected",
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

/** 목록 한 줄의 칸 너비: 고르기 · 제목 · 태그 · 글쓴이 · 언어 · 수정한 날 · 더보기. 발행 상태는 언어 칩이 언어마다 보인다. */
const ROW =
	"grid min-h-10 grid-cols-[32px_minmax(0,1fr)_150px_120px_176px_96px_32px] items-center gap-3 border-divider border-b px-3 text-ink text-type-body";

function PostRow({ row }: { row: Row }) {
	const open = row.state !== undefined;
	return (
		<div className={`${ROW} data-[state=hover]:bg-hover data-[state=selected]:bg-selected`} data-state={row.state}>
			<Checkbox aria-label={`${row.title} 고르기`} checked={row.state === "selected"} />
			<span className="flex min-w-0 items-center gap-2">
				<strong className="truncate font-semibold">{row.title}</strong>
				{open ? <span className="text-muted">{row.slug}</span> : null}
			</span>
			<span className="truncate">{row.tags}</span>
			<span className="truncate">{row.author}</span>
			<LocaleBadge locales={row.locales} />
			<span className="tabular-nums">{row.date}</span>
			{open ? (
				<Button variant="quiet" size="sm" iconOnly aria-label="더보기">
					<Icon icon={Ellipsis} />
				</Button>
			) : (
				<span />
			)}
		</div>
	);
}

/** 사이드바와 본문 칸. 사이드바는 화면 높이를 다 쓰고, 본문은 제 안에서 스크롤한다. */
function Shell({ active, children }: { active: "posts" | "settings"; children: ReactNode }) {
	return (
		<div className="flex h-screen min-h-190 gap-3 bg-surface-0 p-3 font-sans text-ink">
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
	return (
		<Shell active="posts">
			<PageHead
				title={
					<>
						글 <span className="text-muted text-type-body">16편</span>
					</>
				}
			>
				<Button variant="quiet" size="lg">
					<Icon icon={Search} />
					검색
				</Button>
				<SplitButton menuLabel="더 많은 만들기 방법" menu={<MenuItem>템플릿으로 시작하기</MenuItem>}>
					<Icon icon={Plus} />새 글
				</SplitButton>
			</PageHead>
			<div className="flex flex-col pb-14">
				<div className={`${ROW} border-border text-label text-type-label`}>
					<Checkbox aria-label="모두 고르기" indeterminate />
					<span>제목</span>
					<span>태그</span>
					<span>글쓴이</span>
					<span>언어</span>
					<span className="inline-flex items-center gap-1">
						<Icon icon={ArrowDown} size="sm" />
						수정한 날
					</span>
					<Button variant="quiet" size="sm" iconOnly aria-label="열 더하기">
						<Icon icon={Plus} />
					</Button>
				</div>
				{["소식", "안내"].map((name) => (
					<div key={name} className={ROW}>
						<span />
						<strong className="flex items-center gap-2 font-semibold">
							<Icon icon={Folder} />
							{name}
						</strong>
					</div>
				))}
				{ROWS.map((row) => (
					<PostRow key={row.slug} row={row} />
				))}
			</div>
			<footer className="flex items-center gap-3 pb-6 text-label text-type-label">
				<span>1–16 / 16편</span>
				<Button variant="quiet" size="sm">
					25개씩 <Icon icon={ChevronDown} size="sm" />
				</Button>
			</footer>
			<div className="pointer-events-none sticky bottom-6 -mt-14 flex justify-center *:pointer-events-auto">
				<BulkActionBar count={3} onClear={() => {}}>
					<DemoBulkActions />
				</BulkActionBar>
			</div>
		</Shell>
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
	return (
		<Shell active="settings">
			<PageHead title="설정">
				<span className="text-muted text-type-body">변경 사항 1</span>
				<Button variant="quiet">모두 되돌리기</Button>
				<Button variant="primary" size="lg">
					저장하고 적용
				</Button>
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
	);
}

export const ListLight: StoryObj = { name: "목록 · 밝게", render: ListScreen, globals: { theme: "light" } };
export const ListDark: StoryObj = { name: "목록 · 어둡게", render: ListScreen, globals: { theme: "dark" } };
export const SettingsLight: StoryObj = { name: "설정 · 밝게", render: SettingsScreen, globals: { theme: "light" } };
export const SettingsDark: StoryObj = { name: "설정 · 어둡게", render: SettingsScreen, globals: { theme: "dark" } };
