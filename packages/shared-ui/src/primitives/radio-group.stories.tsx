import type { Meta, StoryObj } from "@storybook/react-vite";
import { forced } from "../stories/kit.tsx";
import { RadioGroup } from "./choice.tsx";

const ITEMS = [
	{ value: "move", label: "값 옮기기", description: "다른 필드로 옮겨 둡니다" },
	{ value: "empty", label: "빈 칸으로 시작", note: "12 posts" },
	{ value: "keep", label: "그대로 두기" },
];

const meta = {
	title: "Choices/RadioGroup",
	component: RadioGroup<string>,
	args: { items: ITEMS, defaultValue: "move", "aria-label": "처리 방법" },
	argTypes: { height: { control: "inline-radio", options: ["lg", "md", "sm"] } },
} satisfies Meta<typeof RadioGroup<string>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
export const WithError: Story = { args: { invalid: true } };
export const EmptyValue: Story = { args: { defaultValue: undefined } };
export const LongLabel: Story = {
	args: {
		items: [
			...ITEMS,
			{ value: "long", label: "지금 값을 모든 언어 버전에 복사하고 원문이 바뀌면 다시 번역하도록 표시하기" },
		],
	},
	decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
};
export const ManyItems: Story = {
	args: {
		items: Array.from({ length: 12 }, (_, index) => ({ value: `v${index}`, label: `선택지 ${index + 1}` })),
		defaultValue: "v3",
		height: "sm",
	},
};
