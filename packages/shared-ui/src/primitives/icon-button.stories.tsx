import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUp, Close, OverflowMenuHorizontal, Settings, TrashCan } from "../icons.ts";
import { forced, Line, PSEUDO, Sheet, Stack, StateRow } from "../stories/kit.tsx";
import { IconButton, type IconButtonSize } from "./icon-button.tsx";

const SIZES: readonly IconButtonSize[] = ["md", "sm", "xs"];

const meta = {
	title: "Buttons/IconButton",
	component: IconButton,
	args: { label: "더 보기", children: <OverflowMenuHorizontal />, size: "md", variant: "ghost" },
	argTypes: {
		size: { control: "inline-radio", options: SIZES },
		variant: { control: "inline-radio", options: ["ghost", "primary"] },
		tone: { control: "inline-radio", options: [undefined, "danger", "quiet", "ai"] },
	},
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

const all = (args: Story["args"]) => (
	<Line>
		<IconButton {...args} label="더 보기">
			<OverflowMenuHorizontal />
		</IconButton>
		<IconButton {...args} label="속성" pressed>
			<Settings />
		</IconButton>
		<IconButton {...args} label="지우기" tone="danger">
			<TrashCan />
		</IconButton>
		<IconButton {...args} label="닫기" tone="quiet">
			<Close />
		</IconButton>
		<IconButton {...args} label="보내기" variant="primary">
			<ArrowUp />
		</IconButton>
	</Line>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: all };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: all };
export const Pressed: Story = { parameters: forced("active"), render: all };
export const Disabled: Story = { args: { disabled: true }, render: all };
/** 켜진 토글(`pressed`): 켜진 동안 선택 바탕. 어두운 테마에서는 안쪽 선을 더한다. */
export const Toggled: Story = { args: { pressed: true, label: "속성", children: <Settings /> } };

/** 이름은 툴팁으로 보이고(가리키거나 키보드로 오면), 단축키는 툴팁의 오른쪽에 흐리게. */
export const WithTooltipShortcut: Story = {
	args: { label: "설정", shortcut: ["mod", ","], children: <Settings /> },
	play: async ({ canvasElement }) => {
		canvasElement.querySelector<HTMLButtonElement>(".mt-icon-btn")?.focus();
	},
};

/** 긴 이름: 버튼은 그대로이고 툴팁이 이름 전체를 한 줄로 말한다. */
export const LongLabel: Story = {
	args: { label: "이 글의 모든 언어 버전을 휴지통으로 보내기", children: <TrashCan />, tone: "danger" },
	play: async ({ canvasElement }) => {
		canvasElement.querySelector<HTMLButtonElement>(".mt-icon-btn")?.focus();
	},
};

export const Sizes: Story = {
	render: () => (
		<Stack>
			{SIZES.map((size) => (
				<Line key={size}>
					<IconButton size={size} label="더 보기">
						<OverflowMenuHorizontal />
					</IconButton>
					<IconButton size={size} label="속성" pressed>
						<Settings />
					</IconButton>
					<div data-shape="square" className="sb-square">
						<IconButton size={size} label="닫기">
							<Close />
						</IconButton>
					</div>
				</Line>
			))}
		</Stack>
	),
};

export const States: Story = {
	parameters: PSEUDO,
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{SIZES.map((size) => (
				<StateRow
					key={size}
					name={`ghost ${size}`}
					render={(disabled) => (
						<IconButton size={size} label="더 보기" disabled={disabled}>
							<OverflowMenuHorizontal />
						</IconButton>
					)}
				/>
			))}
			<StateRow
				name="primary"
				render={(disabled) => (
					<IconButton variant="primary" label="보내기" disabled={disabled}>
						<ArrowUp />
					</IconButton>
				)}
			/>
			<StateRow
				name="danger"
				render={(disabled) => (
					<IconButton tone="danger" label="지우기" disabled={disabled}>
						<TrashCan />
					</IconButton>
				)}
			/>
			<StateRow
				name="quiet"
				render={(disabled) => (
					<IconButton tone="quiet" label="닫기" disabled={disabled}>
						<Close />
					</IconButton>
				)}
			/>
		</Sheet>
	),
};
