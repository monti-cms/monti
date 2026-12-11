import type { Meta, StoryObj } from "@storybook/react-vite";
import { fieldFocus, forced } from "../stories/kit.tsx";
import { SecretInput } from "./input.tsx";

const meta = {
	title: "Inputs/SecretInput",
	component: SecretInput,
	args: { defaultValue: "sk-ant-api03-Q2a8xYw", showLabel: "키 보기", hideLabel: "키 가리기", placeholder: "키" },
	decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof SecretInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
/** 칸의 글에 포커스: 잉크 밑줄만(눈 버튼에는 고리가 없다). */
export const FocusVisible: Story = { parameters: fieldFocus("input") };
/** 눈 버튼에 키보드 포커스: 버튼 둘레의 고리만 보이고 밑줄은 쉴 때 색이다. */
export const ButtonFocusVisible: Story = { parameters: fieldFocus("button") };
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
export const WithError: Story = { args: { invalid: true } };
export const EmptyValue: Story = { args: { defaultValue: "" } };
/** 눈을 누른 뒤: 값 전체가 보인다(긴 값). */
export const Shown: Story = {
	args: { defaultValue: "sk-ant-api03-Q2a8xYwVb7nP0rT3sK9mL1dF6hJ4gC2zX5vB8nM0qW3eR7tY" },
	play: async ({ canvasElement }) => {
		canvasElement.querySelector<HTMLButtonElement>(".mt-icon-btn")?.click();
	},
};
/** 비밀번호: 본문 글꼴, 브라우저의 비밀번호 관리자가 채운다. */
export const Password: Story = {
	args: {
		kind: "password",
		autoComplete: "current-password",
		showLabel: "비밀번호 보기",
		hideLabel: "비밀번호 가리기",
	},
};
