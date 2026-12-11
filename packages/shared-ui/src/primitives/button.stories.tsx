import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Add, FolderAdd, Search } from "../icons.ts";
import { forced, Line, PSEUDO, Sheet, Stack, StateRow } from "../stories/kit.tsx";
import { Button, type ButtonVariant, type ControlSize } from "./button.tsx";

const VARIANTS: readonly ButtonVariant[] = [
	"primary",
	"secondary",
	"ghost",
	"ghost-danger",
	"danger",
	"outline-danger",
];
const SIZES: readonly ControlSize[] = ["lg", "md", "sm", "xs"];

const meta = {
	title: "Buttons/Button",
	component: Button,
	args: { children: "저장", variant: "primary", size: "md" },
	argTypes: {
		variant: { control: "select", options: VARIANTS },
		size: { control: "inline-radio", options: SIZES },
	},
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

const variantsRow = (args: Story["args"]) => (
	<Line>
		{VARIANTS.map((variant) => (
			<Button key={variant} {...args} variant={variant}>
				{variant}
			</Button>
		))}
	</Line>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: variantsRow };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: variantsRow };
export const Pressed: Story = { parameters: forced("active"), render: variantsRow };
export const Disabled: Story = { args: { disabled: true }, render: variantsRow };

/** 스스로의 누름이 끈 버튼: 흐리지만 Tab이 서고(`aria-disabled`) 눌러도 아무 일이 없다. */
export const FocusableWhenDisabled: Story = {
	args: { disabled: true, focusableWhenDisabled: true, children: "발행됨" },
};

/** 일하는 동안: 고리가 앞에 서고 채움은 그대로다. 쉴 때도 `loading={false}`라서 폭이 같다(아래 두 줄의 폭을 비교). */
export const Loading: Story = {
	render: (args) => (
		<Stack>
			{SIZES.map((size) => (
				<Line key={size}>
					<Button {...args} size={size} loading={false}>
						저장
					</Button>
					<Button {...args} size={size} loading>
						저장
					</Button>
					<Button {...args} size={size} variant="secondary" icon={<Search />} loading={false}>
						검색
					</Button>
					<Button {...args} size={size} variant="secondary" icon={<Search />} loading>
						검색
					</Button>
				</Line>
			))}
		</Stack>
	),
};

/** 눌러 보면: 말이 바뀌고 일하는 동안에도 폭이 그대로라 옆의 버튼이 움직이지 않는다. */
export const ReservedWidth: Story = {
	render: function Render() {
		const [state, setState] = useState<"idle" | "working" | "done">("idle");
		const press = () => {
			setState("working");
			setTimeout(() => setState("done"), 1200);
		};
		const words = { idle: "발행하기", working: "발행 중…", done: "발행됨" } as const;
		return (
			<Line>
				<Button
					reserve={["발행하기", "발행 중…", "발행됨"]}
					loading={state === "working"}
					disabled={state === "done"}
					focusableWhenDisabled
					onClick={press}
				>
					{words[state]}
				</Button>
				<Button variant="ghost" onClick={() => setState("idle")}>
					되돌리기
				</Button>
			</Line>
		);
	},
};

export const WithIcon: Story = {
	render: () => (
		<Stack>
			{SIZES.map((size) => (
				<Line key={size}>
					<Button size={size} icon={<Add />}>
						새 글
					</Button>
					<Button size={size} variant="secondary" icon={<Search />}>
						검색
					</Button>
					<Button size={size} variant="ghost" icon={<FolderAdd />}>
						폴더
					</Button>
				</Line>
			))}
		</Stack>
	),
};

/** 긴 라벨은 자르지 않는다: 버튼이 넓어진다. */
export const LongLabel: Story = {
	args: { children: "저장하고 모든 언어에 적용한 다음 목록으로 돌아가기" },
	render: variantsRow,
};

/** 떠 있는 네모 면(`data-shape="square"`) 안에서는 6px 모서리. */
export const InSquareSurface: Story = {
	render: () => (
		<div data-shape="square" className="sb-square">
			<Line>
				<Button variant="ghost">취소</Button>
				<Button variant="danger">휴지통으로</Button>
			</Line>
		</div>
	),
};

export const VariantsAndSizes: Story = {
	parameters: PSEUDO,
	render: () => (
		<>
			{SIZES.map((size) => (
				<Sheet key={size} title={`size ${size}`} columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
					{VARIANTS.map((variant) => (
						<StateRow
							key={variant}
							name={variant}
							render={(disabled) => (
								<Button variant={variant} size={size} disabled={disabled}>
									저장
								</Button>
							)}
						/>
					))}
				</Sheet>
			))}
		</>
	),
};
