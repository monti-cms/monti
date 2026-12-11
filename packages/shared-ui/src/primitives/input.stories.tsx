import type { Meta, StoryObj } from "@storybook/react-vite";
import { Renew } from "../icons.ts";
import { fieldFocus, forced, PSEUDO, Sheet, Stack, StateRow } from "../stories/kit.tsx";
import { IconButton } from "./icon-button.tsx";
import { type FieldSize, Input } from "./input.tsx";

const SIZES: readonly FieldSize[] = ["lg", "md", "sm"];

const meta = {
	title: "Inputs/Input",
	component: Input,
	args: { placeholder: "제목", defaultValue: "봄 신상품 안내", size: "md" },
	argTypes: { size: { control: "inline-radio", options: SIZES } },
	decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
/** 끝 버튼에 키보드 포커스: 버튼 둘레의 고리만 보이고 밑줄은 쉴 때 색이다. */
export const ButtonFocusVisible: Story = {
	args: {
		mono: true,
		defaultValue: "spring-new-arrivals",
		action: (
			<IconButton label="제목으로 다시 만들기">
				<Renew />
			</IconButton>
		),
	},
	parameters: fieldFocus("button"),
};
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
/** 틀린 값: 빨간 밑줄이 쉴 때도, 가리킬 때도, 포커스에서도 보인다. */
export const WithError: Story = { args: { invalid: true, defaultValue: "봄 신상품 안내?" } };
export const EmptyValue: Story = { args: { defaultValue: "" } };
/** 긴 값: 칸 안에서 스크롤되고 쉴 때 끝이 "…"(값이라 잘라도 된다). */
export const LongValue: Story = {
	args: { defaultValue: "봄 신상품 안내와 함께 알아 두면 좋은 배송 · 교환 · 환불 규칙을 한곳에 모았습니다" },
};
export const Mono: Story = { args: { mono: true, defaultValue: "spring-new-arrivals", placeholder: "주소" } };
export const ReadOnly: Story = { args: { readOnly: true } };
/** 끝 컨트롤: 칸보다 한 단계 작은 아이콘 버튼이 칸 끝에서 4px 안에 선다. */
export const WithAction: Story = {
	render: () => (
		<Stack>
			{SIZES.map((size) => (
				<Input
					key={size}
					size={size}
					mono
					defaultValue="spring-new-arrivals"
					action={
						<IconButton label="제목으로 다시 만들기">
							<Renew />
						</IconButton>
					}
				/>
			))}
		</Stack>
	),
};

export const States: Story = {
	parameters: PSEUDO,
	decorators: [(Story) => <div style={{ width: "auto" }}>{Story()}</div>],
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{SIZES.map((size) => (
				<StateRow
					key={size}
					name={size}
					render={(disabled) => (
						<div style={{ width: 200 }}>
							<Input size={size} defaultValue="봄 신상품" disabled={disabled} />
						</div>
					)}
				/>
			))}
			<StateRow
				name="error"
				render={(disabled) => (
					<div style={{ width: 200 }}>
						<Input invalid defaultValue="봄 신상품?" disabled={disabled} />
					</div>
				)}
			/>
			<StateRow
				name="empty"
				render={(disabled) => (
					<div style={{ width: 200 }}>
						<Input placeholder="비어 있음" disabled={disabled} />
					</div>
				)}
			/>
		</Sheet>
	),
};
