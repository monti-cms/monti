import type { Meta, StoryObj } from "@storybook/react-vite";
import { forced } from "../stories/kit.tsx";
import { TabLink, TabLinks, Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.tsx";

const meta = { title: "Tabs/Tabs", component: Tabs } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Line: Story = {
	render: () => (
		<Tabs defaultValue="ko">
			<TabsList aria-label="언어">
				<TabsTrigger value="ko">한국어</TabsTrigger>
				<TabsTrigger value="en">English</TabsTrigger>
				<TabsTrigger value="ja">日本語</TabsTrigger>
			</TabsList>
			<TabsContent value="ko">한국어 원문</TabsContent>
		</Tabs>
	),
};
export const CountsAndDots: Story = {
	render: () => (
		<Tabs defaultValue="all">
			<TabsList aria-label="전달 상태">
				<TabsTrigger value="all" count={148}>
					전체
				</TabsTrigger>
				<TabsTrigger value="failed" count={3} countTone="warning" countLabel="실패한 전송 3개">
					실패
				</TabsTrigger>
				<TabsTrigger value="seo" dot="warning" dotLabel="저장하지 않은 변경">
					검색 노출
				</TabsTrigger>
				<TabsTrigger value="ai" dot="proposal" dotLabel="어시스턴트 제안">
					요약
				</TabsTrigger>
			</TabsList>
		</Tabs>
	),
};
export const Bar: Story = {
	render: () => (
		<Tabs defaultValue="props">
			<TabsList variant="bar" inset="panel" aria-label="속성">
				<TabsTrigger value="props">속성</TabsTrigger>
				<TabsTrigger value="seo">검색 노출</TabsTrigger>
				<TabsTrigger value="activity">활동</TabsTrigger>
			</TabsList>
		</Tabs>
	),
};
export const Toolbar: Story = {
	render: () => (
		<Tabs defaultValue="published">
			<TabsList variant="toolbar" aria-label="글 상태">
				<TabsTrigger value="all" count={148}>
					전체
				</TabsTrigger>
				<TabsTrigger value="published" count={120}>
					발행됨
				</TabsTrigger>
				<TabsTrigger value="draft" count={28}>
					초안
				</TabsTrigger>
			</TabsList>
		</Tabs>
	),
};
export const PageLinks: Story = {
	render: () => (
		<nav aria-label="도구">
			<TabLinks>
				<TabLink href="#templates">템플릿</TabLink>
				<TabLink href="#keys" current>
					API 키
				</TabLink>
			</TabLinks>
		</nav>
	),
};
export const EntryLinks: Story = {
	render: () => (
		<nav aria-label="언어">
			<TabLinks variant="entry">
				<TabLink href="#ko" current>
					한국어
				</TabLink>
				<TabLink href="#en">English</TabLink>
			</TabLinks>
		</nav>
	),
};
export const Hover: Story = { ...Line, parameters: forced("hover") };
export const FocusVisible: Story = { ...Line, parameters: forced("focusVisible") };
export const Pressed: Story = { ...Line, parameters: forced("active") };
export const Disabled: Story = {
	render: () => (
		<Tabs defaultValue="ko">
			<TabsList aria-label="언어">
				<TabsTrigger value="ko" disabled>
					한국어
				</TabsTrigger>
				<TabsTrigger value="en">English</TabsTrigger>
			</TabsList>
		</Tabs>
	),
};
export const ManyTabs: Story = {
	render: () => (
		<Tabs defaultValue="ko">
			<TabsList aria-label="언어">
				{["ko", "en", "ja", "zh", "fr", "de", "es", "pt", "it", "nl", "sv", "no"].map((value) => (
					<TabsTrigger key={value} value={value}>
						{value.toUpperCase()}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	),
};
export const LongLabel: Story = {
	render: () => (
		<Tabs defaultValue="long">
			<TabsList aria-label="탭">
				<TabsTrigger value="long">검색 결과와 공유 카드에 보일 이 글의 짧은 설명</TabsTrigger>
			</TabsList>
		</Tabs>
	),
};
