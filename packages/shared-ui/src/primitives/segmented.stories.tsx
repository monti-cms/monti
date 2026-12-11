import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Grid, List } from "../icons.ts";
import { forced, Stack } from "../stories/kit.tsx";
import { Segmented, type SegmentedProps } from "./segmented.tsx";

const ITEMS = [
	{ value: "same", label: "모두 같음" },
	{ value: "each", label: "언어마다" },
	{ value: "source", label: "원문 따름" },
];

function Controlled(props: SegmentedProps<string>) {
	const [value, setValue] = useState(props.value);
	return <Segmented {...props} value={value} onValueChange={setValue} />;
}

const meta = {
	title: "Choices/Segmented",
	component: Segmented<string>,
	args: { items: ITEMS, value: "same", label: "언어별 값", onValueChange: () => {}, size: "md", width: "fit" },
	argTypes: {
		size: { control: "inline-radio", options: ["md", "sm"] },
		width: { control: "inline-radio", options: ["full", "fit"] },
	},
	render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof Segmented<string>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
export const EmptyValue: Story = { args: { value: null } };
export const FullWidth: Story = {
	args: { width: "full" },
	decorators: [(Story) => <div style={{ width: 384 }}>{Story()}</div>],
};
export const Icons: Story = {
	render: () => (
		<Stack>
			<Controlled
				label="보기"
				value="grid"
				onValueChange={() => {}}
				items={[
					{ value: "grid", label: "격자", icon: <Grid /> },
					{ value: "list", label: "목록", icon: <List /> },
				]}
			/>
			<Controlled
				label="보기"
				size="sm"
				value="grid"
				onValueChange={() => {}}
				items={[
					{ value: "grid", label: "격자", icon: <Grid /> },
					{ value: "list", label: "목록", icon: <List /> },
				]}
			/>
		</Stack>
	),
};
export const LongLabel: Story = {
	args: { items: [...ITEMS, { value: "long", label: "원문이 바뀌면 다시 번역" }] },
};
export const ManyItems: Story = {
	args: {
		items: ["월", "화", "수", "목", "금", "토", "일"].map((day) => ({ value: day, label: day })),
		value: "수",
		size: "sm",
	},
};
