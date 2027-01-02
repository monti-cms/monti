import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReadFailure, ReadLoading } from "./read-state.tsx";

const meta = {
	title: "Components/Feedback/ReadState",
	component: ReadFailure,
	args: { title: "불러오지 못했어요", retryLabel: "다시 시도", onRetry: () => {} },
} satisfies Meta<typeof ReadFailure>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Failure: Story = { name: "읽기 실패 · 좁은 화면" };

export const FullPage: Story = {
	name: "읽기 실패 · 본문",
	args: { size: "xl", description: "다시 읽어 주세요." },
};

export const Loading: Story = {
	name: "읽는 중 · 가운데 한 줄",
	render: () => <ReadLoading label="불러오는 중" />,
};

export const InlineDocumentFailure: Story = {
	name: "읽기 실패 · 문서/옆 패널의 간단한 안내",
	args: { presentation: "plain", primary: false },
};

export const DetailPanelFailure: Story = {
	name: "읽기 실패 · 미디어 상세",
	args: { presentation: "panel", primary: false },
};
