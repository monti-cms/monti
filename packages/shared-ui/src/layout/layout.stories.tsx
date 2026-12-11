import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Add } from "../icons.ts";
import { Empty as EmptyState, EmptyStep } from "../patterns/empty.tsx";
import { PageBanner } from "../patterns/page-banner.tsx";
import { PageHeader } from "../patterns/page-header.tsx";
import { PropertyGroup } from "../patterns/property-group.tsx";
import { Banner } from "../primitives/banner.tsx";
import { Button } from "../primitives/button.tsx";
import { Field } from "../primitives/field.tsx";
import { Input } from "../primitives/input.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";
import { LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { DemoSidebar, KO_LABELS } from "../stories/frame-kit.tsx";
import { forced } from "../stories/kit.tsx";
import { Frame, PageColumn } from "./frame.tsx";
import { PropertyPanel, SidePanel } from "./side-panel.tsx";

const meta = {
	title: "Layout/Frame",
	decorators: [
		(Story) => (
			<UiLabelsProvider labels={KO_LABELS}>
				<div style={{ height: 640, width: 1392, display: "flex", border: "1px solid var(--monti-border-muted)" }}>
					<Story />
				</div>
			</UiLabelsProvider>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const page = (
	<PageColumn width="list">
		<PageHeader title="글" address="/posts/:slug">
			<Button variant="primary">
				<Add />새 글
			</Button>
		</PageHeader>
		<EmptyState title="아직 글이 없습니다">
			<EmptyStep>첫 글 쓰기</EmptyStep>
		</EmptyState>
	</PageColumn>
);

function FilePanel({ title = "cover.jpg", long = false }: { title?: string; long?: boolean }) {
	const [open, setOpen] = useState(true);
	if (!open) return null;
	return (
		<SidePanel
			title={title}
			label="파일"
			onClose={() => setOpen(false)}
			footer={<Button variant="primary">저장</Button>}
		>
			<Field label="대체 텍스트">
				<Input defaultValue={long ? LONG_SLUG : "봄의 첫 산책길"} />
			</Field>
			{long && <p>{LONG_TITLE}</p>}
		</SidePanel>
	);
}

export const Default: Story = { render: () => <Frame sidebar={<DemoSidebar />}>{page}</Frame> };
export const WithPanel: Story = {
	render: () => (
		<Frame sidebar={<DemoSidebar />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};
export const Rail: Story = {
	render: () => (
		<Frame sidebar={<DemoSidebar rail />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};
/** 사이트의 띠가 위, 페이지의 띠가 그 아래. 페이지 전체가 띠 아래로 내려간다. */
export const WithBanner: Story = {
	render: () => (
		<Frame sidebar={<DemoSidebar />} banner={<Banner title="로그인이 풀렸습니다" tone="danger" />}>
			<PageBanner>
				<Banner title="읽을 수 없는 키가 있습니다" />
			</PageBanner>
			{page}
		</Frame>
	),
};
export const Hover: Story = {
	parameters: forced("hover"),
	render: () => (
		<Frame sidebar={<DemoSidebar />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};
export const FocusVisible: Story = {
	parameters: forced("focusVisible"),
	render: () => (
		<Frame sidebar={<DemoSidebar />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};
export const Empty: Story = { render: () => <Frame sidebar={<DemoSidebar folders={0} />}>{null}</Frame> };
export const LongContent: Story = {
	render: () => (
		<Frame sidebar={<DemoSidebar title={LONG_TITLE} longNames />} panel={<FilePanel title={LONG_TITLE} long />}>
			<PageColumn width="full">
				<PageHeader title={LONG_TITLE} address={LONG_SLUG} />
			</PageColumn>
		</Frame>
	),
};
export const ManyItems: Story = {
	render: () => (
		<Frame sidebar={<DemoSidebar folders={40} />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};
export const Dark: Story = {
	globals: { theme: "dark" },
	render: () => (
		<Frame sidebar={<DemoSidebar />} panel={<FilePanel />}>
			{page}
		</Frame>
	),
};

function Properties() {
	const [tab, setTab] = useState("props");
	return (
		<PropertyPanel
			label="속성"
			value={tab}
			onValueChange={setTab}
			tabs={[
				{ value: "props", label: "속성" },
				{ value: "seo", label: "검색 노출", dot: "warning", dotLabel: "저장하지 않은 변경" },
			]}
		>
			<PropertyGroup title="발행">
				<Field label="주소">
					<Input defaultValue="/posts/first-spring" />
				</Field>
			</PropertyGroup>
			<PropertyGroup title="분류">
				<Field label="카테고리">
					<Input defaultValue="에세이" />
				</Field>
			</PropertyGroup>
		</PropertyPanel>
	);
}
/** 글의 속성 창: 머리와 × 대신 탭 바가 맨 윗줄. */
export const PropertyPanelStory: Story = {
	name: "PropertyPanel",
	render: () => (
		<Frame sidebar={<DemoSidebar rail />} panel={<Properties />}>
			{page}
		</Frame>
	),
};
