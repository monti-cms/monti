import type { Meta, StoryObj } from "@storybook/react-vite";
import { TabLink, TabLinks, Tabs, TabsList, TabsTrigger } from "../primitives/tabs.tsx";
import { Cell, PSEUDO, Row, Sheet, StateRow } from "../stories/kit.tsx";

const meta = { title: "Overview/Tabs", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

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
			</Sheet>
			<Sheet title="페이지 링크" columns={["기본", "현재"]}>
				<Row name="page">
					<Cell>
						<TabLinks>
							<TabLink href="#settings">설정</TabLink>
						</TabLinks>
					</Cell>
					<Cell>
						<TabLinks>
							<TabLink href="#keys" current>
								API 키
							</TabLink>
						</TabLinks>
					</Cell>
				</Row>
			</Sheet>
		</>
	),
};
