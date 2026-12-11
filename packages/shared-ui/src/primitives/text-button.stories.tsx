import type { Meta, StoryObj } from "@storybook/react-vite";
import { Edit, Renew } from "../icons.ts";
import { forced, Line, PSEUDO, Sheet, Stack, StateRow } from "../stories/kit.tsx";
import { Caret } from "./caret.tsx";
import { TextButton, type TextButtonProps } from "./text-button.tsx";

const VARIANTS: readonly NonNullable<TextButtonProps["variant"]>[] = ["plain", "underline", "quiet", "danger"];

const meta = {
	title: "Buttons/TextButton",
	component: TextButton,
	args: { children: "목록에서 보기", variant: "plain", size: "note" },
	argTypes: {
		variant: { control: "select", options: VARIANTS },
		size: { control: "inline-radio", options: ["note", "caption"] },
	},
} satisfies Meta<typeof TextButton>;
export default meta;
type Story = StoryObj<typeof meta>;

const all = (args: Story["args"]) => (
	<Line>
		{VARIANTS.map((variant) => (
			<TextButton key={variant} {...args} variant={variant}>
				{variant}
			</TextButton>
		))}
		<TextButton {...args} tone="ai">
			✦ 채우기
		</TextButton>
	</Line>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: all };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: all };
export const Pressed: Story = { parameters: forced("active"), render: all };
export const Disabled: Story = { args: { disabled: true }, render: all };

/** 일하는 동안: 고리가 글자 앞에 서고 흐리지 않는다. 쉴 때 `loading={false}`로 고리 자리를 지킨다. */
export const Loading: Story = {
	render: () => (
		<Stack gap={8}>
			<Line>
				<TextButton loading={false}>보내기</TextButton>
				<TextButton loading>보내기</TextButton>
			</Line>
			<Line>
				<TextButton icon={<Renew />} loading={false}>
					다시 만들기
				</TextButton>
				<TextButton icon={<Renew />} loading>
					다시 만들기
				</TextButton>
			</Line>
		</Stack>
	),
};

export const WithIconAndCaret: Story = {
	render: () => (
		<Stack gap={8}>
			<Line>
				<TextButton icon={<Edit />}>이름 바꾸기</TextButton>
				<TextButton size="caption" icon={<Edit />}>
					이름 바꾸기
				</TextButton>
			</Line>
			<Line>
				<TextButton>
					정렬
					<Caret />
				</TextButton>
				<TextButton size="caption" mono>
					claude-sonnet-5-5
					<Caret />
				</TextButton>
			</Line>
		</Stack>
	),
};

/** 문장 안의 글자 버튼: 누르는 자리는 24px이지만 줄 높이는 그대로다. */
export const InSentence: Story = {
	render: () => (
		<p className="mt-text-body" style={{ margin: 0, maxWidth: 420 }}>
			이 글은 다른 글 3편에서 쓰고 있습니다. <TextButton variant="underline">목록에서 보기</TextButton>
		</p>
	),
};

export const LongLabel: Story = { args: { children: "저장하지 않은 변경을 버리고 마지막으로 발행한 상태로 되돌리기" } };

export const States: Story = {
	parameters: PSEUDO,
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{VARIANTS.map((variant) => (
				<StateRow
					key={variant}
					name={variant}
					render={(disabled) => (
						<TextButton variant={variant} disabled={disabled}>
							되돌리기
						</TextButton>
					)}
				/>
			))}
			<StateRow
				name="tone ai"
				render={(disabled) => (
					<TextButton tone="ai" disabled={disabled}>
						✦ 채우기
					</TextButton>
				)}
			/>
		</Sheet>
	),
};
