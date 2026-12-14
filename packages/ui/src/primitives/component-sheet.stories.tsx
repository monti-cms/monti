import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Ellipsis, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { expect, waitFor } from "storybook/test";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../components/ui/dropdown-menu.tsx";
import {
	Button,
	Checkbox,
	Chip,
	Field,
	Icon,
	Input,
	Kbd,
	MenuItem,
	Popover,
	Radio,
	RadioGroup,
	SecretInput,
	SegmentedControl,
	Select,
	SplitButton,
	StatusDot,
	Submenu,
	Switch,
	Tab,
	TabList,
	Tabs,
	Textarea,
} from "../index.ts";

// 시안 `component-sheet-light@2x.png` · `component-sheet-dark@2x.png`과 1:1로 견주는 한 장.
// 대화상자·툴팁·토스트·배너·빈 상태는 packages/ui의 부품이라 여기 없다.
const meta: Meta = {
	title: "Overview/ComponentSheet",
	// 시트는 두 장(밝게·어둡게)으로 견주는 그림이라 부품 문서 쪽을 만들지 않는다.
	tags: ["!autodocs"],
	// 펼쳐 둔 팝오버가 열린 뒤 입력칸으로 초점을 옮겨 화면이 내려가므로, 옮겨 간 초점을 풀고 맨 위로 돌린다.
	play: async () => {
		await waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT"));
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		window.scrollTo(0, 0);
	},
};
export default meta;

const grid3 = "grid grid-cols-3 gap-x-10 gap-y-6";
const row = "mb-4 flex flex-wrap items-center gap-2.5";

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mb-8">
			<h2 className="mt-6 mb-2 font-semibold text-ink text-type-body">{title}</h2>
			{children}
		</section>
	);
}

function Surfaces() {
	const surfaces = [
		{ surface: "frame", look: "bg-frame", title: "frame 틀", caption: "앱 바탕 · Monti 창" },
		{ surface: "block", look: "bg-block", title: "block 흰 판", caption: "목록 · 편집이 놓이는 판" },
		{
			surface: "popover",
			look: "bg-popover shadow-float",
			title: "popover 떠 있는 판",
			caption: "메뉴 · 선택 목록 · 알림",
		},
	] as const;
	return (
		<div className={grid3}>
			{surfaces.map(({ surface, look, title, caption }) => (
				<div key={surface} data-monti-surface={surface} className={`rounded-block p-4 text-ink ${look}`}>
					<strong>{title}</strong>
					<div className="text-ink-soft text-type-caption">{caption}</div>
				</div>
			))}
		</div>
	);
}

function Buttons() {
	return (
		<div className={row}>
			<Button variant="primary">저장하고 적용</Button>
			<Button variant="brand">발행하기</Button>
			<Button variant="primary">승인</Button>
			<Button variant="primary" size="sm">
				받기
			</Button>
			<Button variant="primary" size="xs">
				추가
			</Button>
			<Button>미리보기</Button>
			<Button variant="quiet">버리기</Button>
			<Button variant="danger">휴지통으로</Button>
			<Button variant="primary" disabled>
				발행하기
			</Button>
			<Button disabled>저장</Button>
			<Button variant="primary" loading>
				저장 중
			</Button>
			<SplitButton menu={<MenuItem>템플릿으로 시작하기</MenuItem>} menuLabel="더 많은 만들기 방법">
				<Icon icon={Plus} />새 글
			</SplitButton>
			<Button variant="quiet" iconOnly aria-label="더보기">
				<Icon icon={Ellipsis} />
			</Button>
		</div>
	);
}

function Inputs() {
	return (
		<div className={grid3}>
			<div className="max-w-65">
				<Field label="사이트 이름">
					<Input defaultValue="example.dev" />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="사이트 이름">
					<Input ai defaultValue="Monti 블로그" />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="주소" error="주소는 영문 소문자와 숫자, 하이픈만 쓸 수 있어요">
					<Input defaultValue="post-" />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="검색">
					<Input placeholder="글 찾기" />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="비밀 값">
					<SecretInput defaultValue="sk-monti-1234" />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="말투와 규칙">
					<Textarea defaultValue={"'~다'체로 쓴다. 한 문장은 짧게.\n코드 이름과 제품 이름은 그대로 둔다."} />
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="주소에 언어 표시">
					<Select
						defaultValue="translated"
						options={[
							{ value: "translated", label: "번역만" },
							{ value: "always", label: "항상" },
						]}
					/>
				</Field>
			</div>
			<div className="max-w-65">
				<Field label="긴 이름">
					<Textarea defaultValue="아주 긴 사이트 이름도 줄이지 않고 칸 안에서 이어집니다" />
				</Field>
			</div>
		</div>
	);
}

function Choices() {
	return (
		<div className={row}>
			<Checkbox label="선택 안 함" />
			<Checkbox label="선택함" defaultChecked />
			<Checkbox label="일부" indeterminate checked />
			<Checkbox label="AI가 켬" ai defaultChecked />
			<RadioGroup defaultValue="always">
				<div className="flex flex-wrap items-center gap-2.5">
					<Radio value="translated" label="번역만" />
					<Radio value="always" label="항상 · AI가 고름" ai />
				</div>
			</RadioGroup>
			<Switch label="꺼짐" />
			<Switch label="켜짐" defaultChecked />
			<Switch label="AI가 켬" ai defaultChecked />
			<SegmentedControl
				aria-label="테마"
				defaultValue="system"
				options={[
					{ value: "system", label: "시스템" },
					{ value: "light", label: "밝게" },
					{ value: "dark", label: "어둡게" },
				]}
			/>
		</div>
	);
}

function TabsAndChips() {
	return (
		<>
			<div className={row}>
				<Tabs defaultValue="site">
					<TabList>
						<Tab value="site">사이트</Tab>
						<Tab value="locale">언어</Tab>
						<Tab value="collection">컬렉션</Tab>
						<Tab value="admin">관리자</Tab>
					</TabList>
				</Tabs>
			</div>
			<div className={row}>
				<Tabs defaultValue="ko">
					<TabList>
						<Tab value="ko">한국어</Tab>
						<Tab value="en">English 번역 전</Tab>
						<Tab value="ja">日本語 번역 전</Tab>
					</TabList>
				</Tabs>
				<Button variant="quiet">
					<Icon icon={Plus} />
					언어
				</Button>
			</div>
			<div className={row}>
				<Chip>CMS</Chip>
				<Chip>블로그</Chip>
				<Chip onRemove={() => {}}>상태 초안</Chip>
				<Chip onRemove={() => {}}>기술</Chip>
			</div>
			<div className={row}>
				<StatusDot status="draft" />
				<StatusDot status="changed" />
				<StatusDot status="published" />
				<Kbd>⌘</Kbd>
				<Kbd>K</Kbd>
			</div>
		</>
	);
}

function Floating() {
	return (
		<div className="flex min-h-50 items-start gap-8">
			{/* 시트에서 늘 펼쳐 보이려고 open을 고정한 메뉴를 여기서만 직접 만든다(닫는 처리기가 없어 닫히지 않는다). */}
			<DropdownMenu open modal={false}>
				<DropdownMenuTrigger render={<Button>정렬</Button>} />
				<DropdownMenuContent align="start">
					<MenuItem trail={<Icon icon={Check} size="sm" />}>가나다순</MenuItem>
					<MenuItem>가나다 역순</MenuItem>
					<MenuItem>태그 찾기</MenuItem>
					<Submenu label="모델">
						<MenuItem>Sonnet 5.5</MenuItem>
						<MenuItem>Opus 5.5</MenuItem>
					</Submenu>
				</DropdownMenuContent>
			</DropdownMenu>
			<div className="ml-50">
				<Popover open title="링크" trigger={<Button>링크 넣기</Button>}>
					<Input placeholder="https://" aria-label="주소" />
				</Popover>
			</div>
		</div>
	);
}

function Progress() {
	return (
		<div className={row}>
			<Button loading>불러오는 중</Button>
		</div>
	);
}

function Sheet() {
	return (
		<div className="max-w-300">
			<h1 className="text-type-title">컴포넌트</h1>
			<p className="mt-1 mb-6 text-ink-soft">바탕 셋: frame 틀, block 흰 판, popover 떠 있는 판. 흐림·반투명 없음.</p>
			<Section title="바탕">
				<Surfaces />
			</Section>
			<Section title="버튼">
				<Buttons />
			</Section>
			<Section title="입력">
				<Inputs />
			</Section>
			<Section title="선택">
				<Choices />
			</Section>
			<Section title="탭 · 칩">
				<TabsAndChips />
			</Section>
			<Section title="떠 있는 면">
				<Floating />
			</Section>
			<Section title="상태">
				<Progress />
			</Section>
		</div>
	);
}

export const Light: StoryObj = { name: "밝게", render: Sheet, globals: { theme: "light" } };
export const Dark: StoryObj = { name: "어둡게", render: Sheet, globals: { theme: "dark" } };
