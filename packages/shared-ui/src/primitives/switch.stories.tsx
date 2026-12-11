import type { Meta, StoryObj } from "@storybook/react-vite";
import { forced, Stack } from "../stories/kit.tsx";
import { Switch } from "./choice.tsx";

const meta = {
	title: "Choices/Switch",
	component: Switch,
	args: { label: "폴더 사용", defaultChecked: true },
	argTypes: { height: { control: "inline-radio", options: ["lg", "md", "sm"] } },
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

const pair = (args: Story["args"]) => (
	<Stack gap={8}>
		<Switch {...args} label="꺼짐" defaultChecked={false} />
		<Switch {...args} label="켜짐" defaultChecked />
	</Stack>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: pair };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: pair };
export const Pressed: Story = { parameters: forced("active"), render: pair };
export const Disabled: Story = { args: { disabled: true }, render: pair };
export const WithError: Story = { args: { invalid: true }, render: pair };
export const ReadOnly: Story = { args: { readOnly: true }, render: pair };
/** 설정의 스위치 줄: 말이 앞, 스위치가 줄 끝(`spread`), 입력 칸과 같은 36px 줄. */
export const Spread: Story = {
	args: { spread: true, height: "lg", description: "글을 폴더로 묶습니다" },
	decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
};
export const LongLabel: Story = {
	args: { label: "발행할 때마다 모든 언어 버전의 발행일을 오늘로 맞추고 사이트 지도를 다시 만들기", spread: true },
	decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
};
