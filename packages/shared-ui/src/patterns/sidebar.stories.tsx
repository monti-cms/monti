import type { Meta, StoryObj } from "@storybook/react-vite";
import { LONG_TITLE } from "../stories/extremes.ts";
import { DemoSidebar } from "../stories/frame-kit.tsx";
import { forced } from "../stories/kit.tsx";
import { NavLink } from "./nav-link.tsx";

const meta = {
	title: "Layout/Sidebar",
	decorators: [
		(Story) => (
			<div style={{ height: 680, display: "flex" }}>
				<Story />
			</div>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: () => <DemoSidebar /> };
/** 레일: 아이콘만, 가리키면 툴팁이 이름과 수를 말한다. 실패가 있는 행은 위험 점. */
export const Rail: Story = { render: () => <DemoSidebar rail /> };
export const Hover: Story = { parameters: forced("hover"), render: () => <DemoSidebar /> };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => <DemoSidebar /> };
export const Empty: Story = { render: () => <DemoSidebar folders={0} /> };
/** 긴 사이트 이름은 잘리고(값), 긴 행 이름은 줄을 바꾼다(라벨). */
export const LongContent: Story = { render: () => <DemoSidebar title={LONG_TITLE} longNames /> };
export const ManyItems: Story = { render: () => <DemoSidebar folders={40} /> };
export const Dark: Story = { globals: { theme: "dark" }, render: () => <DemoSidebar /> };

const links = (
	<div style={{ width: 232, display: "grid", gap: 2 }}>
		<NavLink label="게시글" end="posts" current href="#posts" />
		<NavLink label="노트" end="notes" dot dotLabel="저장하지 않은 변경" href="#notes" />
		<NavLink label="태그" end="tags" href="#tags" />
	</div>
);
/** 종이 위의 같은 행(설정의 컬렉션 목록): 끝은 mono 식별자. */
export const PageLinks: Story = { render: () => links };
export const PageLinksHover: Story = { parameters: forced("hover"), render: () => links };
