import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Grid, Inline, Stack } from "./layout.tsx";

const meta = { title: "Primitives/Layout", component: Box } satisfies Meta<typeof Box>;
export default meta;
type Story = StoryObj<typeof meta>;
export const BoxSurface: Story = {
	render: () => (
		<Box padding={16} background="tool" border="all" radius="lg">
			도구 바탕 상자
		</Box>
	),
};
export const StackColumn: Story = {
	render: () => (
		<Stack gap={8}>
			<Box padding={8} background="muted">
				첫 줄
			</Box>
			<Box padding={8} background="muted">
				둘째 줄
			</Box>
		</Stack>
	),
};
export const StackRow: Story = {
	render: () => (
		<Stack direction="row" gap={12} align="center">
			<span>제목</span>
			<span>값</span>
		</Stack>
	),
};
export const InlineCentered: Story = {
	render: () => (
		<Inline gap={8}>
			<span>아이콘</span>
			<span>이름</span>
		</Inline>
	),
};
export const GridColumns: Story = {
	render: () => (
		<Grid columns={3} gap={12}>
			{["하나", "둘", "셋", "넷", "다섯", "여섯"].map((text) => (
				<Box key={text} padding={12} background="muted">
					{text}
				</Box>
			))}
		</Grid>
	),
};
export const ResponsiveTiles: Story = {
	render: () => (
		<Grid columns="tiles" dense>
			{["첫째", "둘째", "셋째", "넷째"].map((text) => (
				<Box key={text} padding={12} border="all" radius="md">
					{text}
				</Box>
			))}
		</Grid>
	),
};
