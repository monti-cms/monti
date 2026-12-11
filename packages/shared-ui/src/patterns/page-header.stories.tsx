import type { Meta, StoryObj } from "@storybook/react-vite";
import { Add, Search } from "../icons.ts";
import { Button } from "../primitives/button.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { PageHeader, PagePath } from "./page-header.tsx";

const meta = {
	title: "Page/PageHeader",
	decorators: [
		(Story) => (
			<Width>
				<Story />
			</Width>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const actions = (
	<>
		<Button variant="secondary">가져오기</Button>
		<Button variant="primary">
			<Add />새 글
		</Button>
	</>
);
const path = (
	<PagePath
		label="폴더 경로"
		steps={[{ label: "미디어" }, { label: "표지" }, { label: "지역별" }]}
		current="2026 가을 걷기 길 백과 — 지역별 대표 사진 (강원·경상·전라·제주)"
	/>
);

export const Default: Story = {
	render: () => (
		<PageHeader title="게시글" address="/posts/:slug">
			{actions}
		</PageHeader>
	),
};
export const Bar: Story = {
	render: () => (
		<PageHeader layout="bar" title="글" note="5 / 26편">
			<Button variant="ghost">
				<Search />
				검색
			</Button>
			<Button variant="primary">
				<Add />새 글
			</Button>
		</PageHeader>
	),
};
export const Trail: Story = { render: () => <PageHeader title="뉴스" trail="게시글 /" /> };
export const WithPath: Story = { render: () => <PageHeader layout="bar" title={path} note="비어 있음" /> };
export const FoldedPath: Story = {
	render: () => (
		<PageHeader
			layout="bar"
			title={
				<PagePath
					label="폴더 경로"
					steps={[{ label: "미디어" }, { label: "표지" }, { label: "2025" }, { label: "지역별" }]}
					fold={2}
					foldLabel="가린 폴더"
					current="대표 사진"
				/>
			}
		/>
	),
};
export const Hover: Story = {
	parameters: forced("hover"),
	render: () => (
		<PageHeader layout="bar" title={path}>
			{actions}
		</PageHeader>
	),
};
export const FocusVisible: Story = {
	parameters: forced("focusVisible"),
	render: () => (
		<PageHeader layout="bar" title={path}>
			{actions}
		</PageHeader>
	),
};
export const Disabled: Story = {
	render: () => (
		<PageHeader title="설정">
			<Button variant="primary" disabled>
				저장
			</Button>
		</PageHeader>
	),
};
/** 동작이 없어도 제목 행은 36px라 잉크 선이 같은 높이다. */
export const Empty: Story = { render: () => <PageHeader title="설정" /> };
/** 200자 제목은 줄을 바꾸고(자르지 않음), 120자 주소는 잘린다. 동작은 끝에 제 크기로 남는다. */
export const LongContent: Story = {
	render: () => (
		<>
			<PageHeader title={LONG_TITLE} address={LONG_SLUG}>
				{actions}
			</PageHeader>
			<PageHeader
				layout="bar"
				title={
					<PagePath label="폴더 경로" steps={[{ label: LONG_TITLE }, { label: LONG_SLUG }]} current={LONG_TITLE} />
				}
			>
				{actions}
			</PageHeader>
		</>
	),
};
export const ManyItems: Story = {
	render: () => (
		<PageHeader
			title="도구"
			assistant={
				<IconButton label="찾기">
					<Search />
				</IconButton>
			}
		>
			<Button variant="ghost">내보내기</Button>
			<Button variant="ghost">가져오기</Button>
			<Button variant="secondary">전달</Button>
			<Button variant="primary">새 키</Button>
		</PageHeader>
	),
};
export const Dark: Story = {
	globals: { theme: "dark" },
	render: () => (
		<PageHeader title="게시글" address="/posts/:slug">
			{actions}
		</PageHeader>
	),
};
