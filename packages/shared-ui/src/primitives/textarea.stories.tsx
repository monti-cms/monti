import type { Meta, StoryObj } from "@storybook/react-vite";
import { Renew } from "../icons.ts";
import { fieldFocus, forced } from "../stories/kit.tsx";
import { IconButton } from "./icon-button.tsx";
import { Textarea } from "./input.tsx";

const meta = {
	title: "Inputs/Textarea",
	component: Textarea,
	args: { placeholder: "요약", defaultValue: "봄에 새로 들어온 상품을 소개합니다.", size: "md" },
	argTypes: { size: { control: "inline-radio", options: ["md", "sm"] } },
	decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
export const WithError: Story = { args: { invalid: true } };
export const EmptyValue: Story = { args: { defaultValue: "" } };
/** 긴 글: 칸이 글만큼 아래로 자란다. */
export const LongValue: Story = {
	args: {
		defaultValue:
			"봄에 새로 들어온 상품을 소개합니다. 가벼운 겉옷과 셔츠, 바닥이 얇은 신발까지 이번 계절에 맞춘 상품을 한곳에 모았고, 배송과 교환 규칙도 함께 정리했습니다.",
	},
};
export const ThreeRows: Story = { args: { rows: 3, defaultValue: "" } };
const WITH_ACTION = {
	defaultValue: "봄에 새로 들어온 상품을 소개합니다. 가벼운 겉옷과 셔츠, 바닥이 얇은 신발까지 모았습니다.",
	action: (
		<IconButton label="다시 만들기">
			<Renew />
		</IconButton>
	),
};
/** 끝 컨트롤은 첫 줄 높이에 선다. */
export const WithAction: Story = { args: WITH_ACTION };
/** 끝 버튼에 키보드 포커스: 버튼 둘레의 고리만 보이고 밑줄은 쉴 때 색이다. */
export const ButtonFocusVisible: Story = { args: WITH_ACTION, parameters: fieldFocus("button") };
