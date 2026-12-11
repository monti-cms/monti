import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Add } from "../icons.ts";
import { forced, Line, PSEUDO, Sheet, StateRow } from "../stories/kit.tsx";
import { Button } from "./button.tsx";
import { MenuItem } from "./menu.tsx";
import { SplitButton } from "./split-button.tsx";

const MENU = (
	<>
		<MenuItem caption="발행일 2026. 10. 01 그대로">발행하기</MenuItem>
		<MenuItem caption="발행일 2026. 12. 11">오늘 날짜로 다시 발행</MenuItem>
	</>
);

const meta = {
	title: "Buttons/SplitButton",
	component: SplitButton,
	args: { children: "발행하기", menuLabel: "발행 방법", menu: MENU, variant: "primary" },
	argTypes: { variant: { control: "inline-radio", options: ["primary", "secondary"] } },
} satisfies Meta<typeof SplitButton>;
export default meta;
type Story = StoryObj<typeof meta>;

const both = (args: Story["args"]) => (
	<Line>
		<SplitButton {...args} menuLabel="발행 방법" menu={MENU} variant="primary">
			발행하기
		</SplitButton>
		<SplitButton {...args} menuLabel="발행 방법" menu={MENU} variant="secondary">
			발행됨
		</SplitButton>
	</Line>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: both };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: both };
export const Pressed: Story = { parameters: forced("active"), render: both };
/** 지금 정말 할 수 없을 때: 말이 까닭을 말한다. 왼쪽 반은 포커스를 지키고 ▾는 메뉴를 열지 않는다. */
export const Disabled: Story = { args: { disabled: true, children: "발행됨" } };
/** 일하는 동안: 고리가 말 앞에, 양쪽 반 모두 누를 수 없다. 쉴 때도 같은 폭(위 줄과 아래 줄을 비교). */
export const Loading: Story = {
	render: () => (
		<Line>
			<SplitButton menuLabel="발행 방법" menu={MENU} loading={false}>
				발행하기
			</SplitButton>
			<SplitButton menuLabel="발행 방법" menu={MENU} loading>
				발행하기
			</SplitButton>
			<SplitButton menuLabel="새로 만들기" menu={MENU} icon={<Add />} loading={false}>
				새 게시글
			</SplitButton>
			<SplitButton menuLabel="새로 만들기" menu={MENU} icon={<Add />} loading>
				새 게시글
			</SplitButton>
		</Line>
	),
};
export const WithIcon: Story = { args: { icon: <Add />, children: "새 게시글", menuLabel: "새로 만들기" } };
export const LongLabel: Story = { args: { children: "모든 언어를 한꺼번에 발행하기" } };
/** 메뉴가 열린 상태: 알약 전체 아래, 끝에 맞춘다. */
export const MenuOpen: Story = {
	play: async ({ canvasElement }) => {
		canvasElement.querySelector<HTMLButtonElement>(".mt-split-caret")?.click();
	},
};

/** 눌러 보면: 발행하는 동안과 "발행됨"이 된 뒤에도 폭이 같아 옆의 버튼이 움직이지 않는다. */
export const ReservedWidth: Story = {
	render: function Render() {
		const [state, setState] = useState<"idle" | "working" | "done">("idle");
		const words = { idle: "발행하기", working: "발행 중…", done: "발행됨" } as const;
		return (
			<Line>
				<SplitButton
					menuLabel="발행 방법"
					menu={MENU}
					reserve={Object.values(words)}
					loading={state === "working"}
					disabled={state === "done"}
					onClick={() => {
						setState("working");
						setTimeout(() => setState("done"), 1200);
					}}
				>
					{words[state]}
				</SplitButton>
				<Button variant="ghost" onClick={() => setState("idle")}>
					되돌리기
				</Button>
			</Line>
		);
	},
};

export const States: Story = {
	parameters: PSEUDO,
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{(["primary", "secondary"] as const).map((variant) => (
				<StateRow
					key={variant}
					name={variant}
					render={(disabled) => (
						<SplitButton variant={variant} menuLabel="발행 방법" menu={MENU} disabled={disabled}>
							발행하기
						</SplitButton>
					)}
				/>
			))}
		</Sheet>
	),
};
