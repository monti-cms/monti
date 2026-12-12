import type { Meta, StoryObj } from "@storybook/react-vite";
import { EntryStatus } from "./entry-status.tsx";
import { Stack } from "./layout.tsx";

const meta = {
	title: "Status/EntryStatus",
	component: EntryStatus,
	args: { status: "draft", children: "초안" },
} satisfies Meta<typeof EntryStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Draft: Story = {};
export const Published: Story = { args: { status: "published", children: "발행됨" } };
export const Changed: Story = { args: { status: "changed", children: "바뀜" } };
/** 목록의 상태 열: 이름은 조용한 색, 표시만 제 색. */
export const Quiet: Story = {
	render: () => (
		<Stack gap={8}>
			<EntryStatus status="draft" quiet>
				초안
			</EntryStatus>
			<EntryStatus status="published" quiet>
				발행됨
			</EntryStatus>
			<EntryStatus status="changed" quiet>
				바뀜
			</EntryStatus>
		</Stack>
	),
};
/** 이름 없이 표시만(꾸밈). */
export const MarkOnly: Story = { args: { status: "changed", children: undefined } };
