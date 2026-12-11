import type { Meta, StoryObj } from "@storybook/react-vite";
import { Heading, Text } from "./text.tsx";

const meta = { title: "Primitives/Text", component: Text, args: { children: "본문 글자" } } satisfies Meta<typeof Text>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Roles: Story = {
	render: () => (
		<div>
			<Text variant="micro">micro</Text>
			<Text variant="caption">caption</Text>
			<Text variant="note">note</Text>
			<Text variant="label">label</Text>
			<Text variant="body">body</Text>
			<Text variant="reading">reading</Text>
			<Text variant="code" mono>
				code
			</Text>
		</div>
	),
};
export const Tones: Story = {
	render: () => (
		<div>
			<Text tone="muted">흐림</Text>
			<Text tone="warning">주의</Text>
			<Text tone="danger">위험</Text>
			<Text tone="success">성공</Text>
			<Text tone="ai">어시스턴트</Text>
		</div>
	),
};
export const TruncatedValue: Story = { args: { truncate: true, children: "spring-new-arrivals-with-a-long-value" } };
export const PreservedLines: Story = { args: { preserveLines: true, children: "첫 줄\n둘째 줄" } };
export const Clamped: Story = {
	args: { lines: 2, children: "긴 문장을 여러 줄로 보여 줍니다. 마지막 줄은 지정한 줄 수에서 멈춥니다." },
};
export const HeadingRoles: Story = {
	render: () => (
		<div>
			<Heading as="h1" variant="page">
				페이지 제목
			</Heading>
			<Heading as="h2" variant="title">
				절 제목
			</Heading>
			<Heading as="h3" variant="heading">
				본문 제목
			</Heading>
			<Heading as="h4" variant="label">
				작은 제목
			</Heading>
		</div>
	),
};
export const LongHeading: Story = {
	render: () => <Heading truncate>검색 결과와 공유 카드에 보일 이 글의 짧은 설명</Heading>,
};
