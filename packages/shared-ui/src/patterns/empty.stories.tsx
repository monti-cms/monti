import type { Meta, StoryObj } from "@storybook/react-vite";
import { LONG_LABEL, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { Empty, EmptyStep } from "./empty.tsx";

const meta = {
	title: "Page/Empty",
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

const steps = (
	<Empty title="아직 글이 없습니다">
		<EmptyStep onSelect={() => {}}>새 글 쓰기</EmptyStep>
		<EmptyStep href="#import">마크다운 가져오기</EmptyStep>
	</Empty>
);
export const Default: Story = { render: () => steps };
export const Ordered: Story = {
	render: () => (
		<Empty title="사이트를 연결하세요">
			<EmptyStep number="01">스키마 파일 만들기</EmptyStep>
			<EmptyStep number="02">키 넣기</EmptyStep>
			<EmptyStep number="03">첫 글 쓰기</EmptyStep>
		</Empty>
	),
};
export const Hover: Story = { parameters: forced("hover"), render: () => steps };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => steps };
/** 할 일이 없으면 제목과 조용한 한 줄만. */
export const TitleOnly: Story = {
	render: () => <Empty title="아직 키가 없습니다." description="키를 넣으면 여기에 보입니다." />,
};
export const LongContent: Story = {
	render: () => (
		<Empty title={LONG_TITLE} description={LONG_LABEL}>
			<EmptyStep>{LONG_TITLE}</EmptyStep>
			<EmptyStep number="02">{LONG_LABEL}</EmptyStep>
		</Empty>
	),
};
export const ManyItems: Story = {
	render: () => (
		<Empty title="아직 아무것도 없습니다">
			{Array.from({ length: 8 }, (_, index) => (
				<EmptyStep key={`step-${index + 1}`} number={String(index + 1).padStart(2, "0")}>
					할 일 {index + 1}
				</EmptyStep>
			))}
		</Empty>
	),
};
export const Dark: Story = { globals: { theme: "dark" }, render: () => steps };
