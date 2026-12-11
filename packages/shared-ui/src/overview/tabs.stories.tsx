import type { Meta, StoryObj } from "@storybook/react-vite";
import { TabLink, TabLinks, Tabs, TabsList, TabsTrigger } from "../primitives/tabs.tsx";
import { Cell, PSEUDO, Row, Sheet, StateRow } from "../stories/kit.tsx";

const meta = { title: "Overview/Tabs", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const MANY_TABS = ["개요", "게시글", "미디어", "검색 노출", "언어", "공유", "기록", "고급 설정"];

export const Overview: Story = {
	render: () => (
		<>
			<Sheet title="전환 탭" columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
				<StateRow
					name="line"
					render={(disabled) => (
						<Tabs defaultValue="ko">
							<TabsList aria-label="언어">
								<TabsTrigger value="ko" disabled={disabled}>
									한국어
								</TabsTrigger>
								<TabsTrigger value="en">English</TabsTrigger>
							</TabsList>
						</Tabs>
					)}
				/>
				<StateRow
					name="toolbar"
					render={(disabled) => (
						<Tabs defaultValue="all">
							<TabsList variant="toolbar" aria-label="상태">
								<TabsTrigger value="all" disabled={disabled} count={148}>
									전체
								</TabsTrigger>
								<TabsTrigger value="draft">초안</TabsTrigger>
							</TabsList>
						</Tabs>
					)}
				/>
				<Row name="disabled tab">
					<Cell>
						<Tabs defaultValue="archived">
							<TabsList aria-label="사용할 수 없는 탭">
								<TabsTrigger value="archived" disabled>
									보관됨
								</TabsTrigger>
							</TabsList>
						</Tabs>
					</Cell>
				</Row>
			</Sheet>
			<Sheet title="막대 탭 · 첫 글자 시작선" columns={["panel · 24px", "page · 32px", "none · 0px"]}>
				<Row name="bar">
					{(["panel", "page", "none"] as const).map((inset) => (
						<Cell key={inset}>
							<div style={{ width: 320 }}>
								<Tabs defaultValue="props">
									<TabsList variant="bar" inset={inset} aria-label="설정">
										<TabsTrigger value="props">속성</TabsTrigger>
										<TabsTrigger value="seo">검색 노출</TabsTrigger>
										<TabsTrigger value="activity">활동</TabsTrigger>
									</TabsList>
								</Tabs>
							</div>
						</Cell>
					))}
				</Row>
			</Sheet>
			<Sheet title="페이지 · 항목 링크" columns={["page", "entry"]}>
				<Row name="links">
					<Cell>
						<TabLinks>
							<TabLink href="#settings">설정</TabLink>
							<TabLink href="#keys" current>
								API 키
							</TabLink>
						</TabLinks>
					</Cell>
					<Cell>
						<TabLinks variant="entry">
							<TabLink href="#ko" current>
								한국어
							</TabLink>
							<TabLink href="#en">English</TabLink>
						</TabLinks>
					</Cell>
				</Row>
			</Sheet>
			<Sheet title="개수 · 변경 표시 · 긴 이름" columns={["예시"]}>
				<Row name="counts + dots">
					<Cell>
						<Tabs defaultValue="failed">
							<TabsList aria-label="변경 상태">
								<TabsTrigger value="all" count={148}>
									전체
								</TabsTrigger>
								<TabsTrigger value="failed" count={3} countTone="warning" countLabel="실패 3개">
									실패
								</TabsTrigger>
								<TabsTrigger value="changed" dot="warning" dotLabel="저장하지 않은 변경">
									변경
								</TabsTrigger>
							</TabsList>
						</Tabs>
					</Cell>
				</Row>
				<Row name="long label">
					<Cell>
						<Tabs defaultValue="long">
							<TabsList aria-label="길이가 긴 탭 이름">
								<TabsTrigger value="long">이 탭 이름은 잘리거나 줄임표로 바뀌지 않습니다</TabsTrigger>
							</TabsList>
						</Tabs>
					</Cell>
				</Row>
			</Sheet>
			<Sheet title="탭이 많을 때 · 가로로 스크롤" columns={["스크롤 가능한 줄"]}>
				<Row name="many tabs">
					<Cell>
						<div style={{ width: 680 }}>
							<Tabs defaultValue="개요">
								<TabsList aria-label="여러 설정 항목">
									{MANY_TABS.map((label) => (
										<TabsTrigger key={label} value={label}>
											{label}
										</TabsTrigger>
									))}
								</TabsList>
							</Tabs>
						</div>
					</Cell>
				</Row>
			</Sheet>
		</>
	),
};
