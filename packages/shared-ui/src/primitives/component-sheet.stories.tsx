import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Ellipsis, Plus } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { expect, waitFor } from "storybook/test";
import {
	Button,
	Card,
	Checkbox,
	Chip,
	Field,
	Icon,
	Input,
	Kbd,
	MenuItem,
	Popover,
	ProgressBar,
	Radio,
	RadioGroup,
	SecretInput,
	SegmentedControl,
	Select,
	SplitButton,
	StatusDot,
	Switch,
	Tab,
	TabList,
	Tabs,
	Textarea,
} from "../index.ts";
import { MenuPopup } from "./menu.tsx";

// 시안 `component-sheet-light@2x.png` · `component-sheet-dark@2x.png`과 1:1로 견주는 한 장.
// 대화상자·툴팁·토스트·배너·빈 상태는 packages/ui의 부품이라 여기 없다.
const meta: Meta = {
	title: "ComponentSheet",
	parameters: {
		// 시안의 "포커스" 버튼과 "입력 포커스" 칸만 초점 상태로 둔다.
		pseudo: { focusVisible: ["#sheet-focus-button"], focus: ["#sheet-focus-input"] },
	},
	// 펼쳐 둔 팝오버가 열린 뒤 입력칸으로 초점을 옮겨 화면이 내려가므로, 옮겨 간 초점을 풀고 맨 위로 돌린다.
	play: async () => {
		await waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT"));
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		window.scrollTo(0, 0);
	},
};
export default meta;

const grid3: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px 40px" };
const fieldWidth: CSSProperties = { maxWidth: 260 };

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section style={{ marginBottom: 32 }}>
			<h2 className="sb-cap" style={{ color: "var(--monti-ink)", fontWeight: 600, fontSize: 14 }}>
				{title}
			</h2>
			{children}
		</section>
	);
}

function Depth() {
	const levels = [
		{ level: 0, title: "0 페이지", caption: "바탕 · 그림자 없음" },
		{ level: 1, title: "1 카드 · 사이드바", caption: "아주 옅은 그림자" },
		{ level: 2, title: "2 떠 있는 면", caption: "메뉴 · 카드 · 막대 · 대화상자" },
	] as const;
	return (
		<div style={grid3}>
			{levels.map(({ level, title, caption }) => (
				<Card key={level} level={level}>
					<strong>{title}</strong>
					<div style={{ color: "var(--monti-label)", fontSize: 12 }}>{caption}</div>
				</Card>
			))}
		</div>
	);
}

function Buttons() {
	return (
		<div className="sb-row">
			<Button variant="primary" size="lg">
				저장하고 적용
			</Button>
			<Button variant="primary">발행하기</Button>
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
			<Button variant="primary" id="sheet-focus-button">
				포커스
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
		<div style={grid3}>
			<div style={fieldWidth}>
				<Field label="사이트 이름">
					<Input size="lg" defaultValue="example.dev" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="사이트 이름">
					<Input size="lg" ai defaultValue="Monti 블로그" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="주소" error="주소는 영문 소문자와 숫자, 하이픈만 쓸 수 있어요">
					<Input size="lg" defaultValue="post-" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="검색">
					<Input size="lg" placeholder="글 찾기" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="입력 포커스">
					<Input size="lg" id="sheet-focus-input" defaultValue="블로그를 다시 만든 이유" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="비밀 값">
					<SecretInput size="lg" defaultValue="sk-monti-1234" />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="말투와 규칙">
					<Textarea defaultValue={"'~다'체로 쓴다. 한 문장은 짧게.\n코드 이름과 제품 이름은 그대로 둔다."} />
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="주소에 언어 표시">
					<Select
						size="lg"
						defaultValue="translated"
						options={[
							{ value: "translated", label: "번역만" },
							{ value: "always", label: "항상" },
						]}
					/>
				</Field>
			</div>
			<div style={fieldWidth}>
				<Field label="긴 이름">
					<Textarea defaultValue="아주 긴 사이트 이름도 줄이지 않고 칸 안에서 이어집니다" />
				</Field>
			</div>
		</div>
	);
}

function Choices() {
	return (
		<div className="sb-row">
			<Checkbox label="선택 안 함" />
			<Checkbox label="선택함" defaultChecked />
			<Checkbox label="일부" indeterminate checked />
			<RadioGroup defaultValue="always">
				<div className="sb-row" style={{ margin: 0 }}>
					<Radio value="translated" label="번역만" />
					<Radio value="always" label="항상" />
				</div>
			</RadioGroup>
			<Switch label="꺼짐" />
			<Switch label="켜짐" defaultChecked />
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
			<div className="sb-row">
				<Tabs defaultValue="site">
					<TabList>
						<Tab value="site">사이트</Tab>
						<Tab value="locale">언어</Tab>
						<Tab value="collection">컬렉션</Tab>
						<Tab value="admin">관리자</Tab>
					</TabList>
				</Tabs>
			</div>
			<div className="sb-row">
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
			<div className="sb-row">
				<Chip>CMS</Chip>
				<Chip>블로그</Chip>
				<Chip onRemove={() => {}}>상태 초안</Chip>
				<Chip onRemove={() => {}}>기술</Chip>
			</div>
			<div className="sb-row">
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
		<div style={{ display: "flex", gap: 32, alignItems: "flex-start", minHeight: 200 }}>
			{/* 시트에서 늘 펼쳐 보이려고 open을 고정한 메뉴를 여기서만 직접 만든다(닫는 처리기가 없어 닫히지 않는다). */}
			<BaseMenu.Root open modal={false}>
				<BaseMenu.Trigger render={<Button>정렬</Button>} />
				<MenuPopup align="start">
					<MenuItem trail={<Icon icon={Check} size="sm" />}>가나다순</MenuItem>
					<MenuItem>가나다 역순</MenuItem>
					<MenuItem>태그 찾기</MenuItem>
				</MenuPopup>
			</BaseMenu.Root>
			<div style={{ marginLeft: 200 }}>
				<Popover open title="링크" trigger={<Button>링크 넣기</Button>}>
					<Input placeholder="https://" aria-label="주소" />
				</Popover>
			</div>
		</div>
	);
}

function Progress() {
	return (
		<div className="sb-col" style={{ width: 240 }}>
			<ProgressBar label="진행" value={62} />
			<Button loading>불러오는 중</Button>
		</div>
	);
}

function Sheet() {
	return (
		<div style={{ maxWidth: 1200 }}>
			<h1 style={{ margin: 0, fontSize: 24, lineHeight: "32px", fontWeight: 600 }}>컴포넌트</h1>
			<p style={{ margin: "4px 0 24px", color: "var(--monti-label)" }}>
				깊이 3단계: 0 페이지, 1 카드·사이드바, 2 떠 있는 면. 흐림·반투명 없음.
			</p>
			<Section title="깊이">
				<Depth />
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
