import type { Meta, StoryObj } from "@storybook/react-vite";
import { forced, PSEUDO, Sheet, StateRow } from "../stories/kit.tsx";
import { Select, type SelectItem } from "./select.tsx";

const TOPICS: SelectItem<string>[] = [
	{ value: "guide", label: "안내" },
	{ value: "notice", label: "공지" },
	{ value: "release", label: "릴리스" },
];

const meta = {
	title: "Inputs/Select",
	component: Select<string>,
	args: { items: TOPICS, defaultValue: "guide", label: "주제", size: "md", placeholder: "고르기…" },
	argTypes: { size: { control: "inline-radio", options: ["lg", "md", "sm"] } },
	decorators: [(Story) => <div style={{ width: 240 }}>{Story()}</div>],
} satisfies Meta<typeof Select<string>>;
export default meta;
type Story = StoryObj<typeof meta>;

const open = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
	canvasElement.querySelector<HTMLButtonElement>(".mt-select")?.click();
};

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
export const Pressed: Story = { parameters: forced("active") };
export const Disabled: Story = { args: { disabled: true } };
export const WithError: Story = { args: { invalid: true } };
export const EmptyValue: Story = { args: { defaultValue: null } };
export const ReadOnly: Story = { args: { readOnly: true } };
/** 열린 목록: 칸의 상자 시작에서 칸과 같은 폭, 행 글자가 칸 글자와 한 시작선. */
export const Open: Story = { play: open };
export const LongLabel: Story = {
	args: {
		items: [...TOPICS, { value: "long", label: "2026년 상반기 제품 출시 공지와 이벤트 안내 모음" }],
		defaultValue: "long",
	},
	play: open,
};
/** 많은 항목: 목록이 창 안에서 줄고 안에서 스크롤된다. 묶음 이름과 구분선. */
export const ManyItems: Story = {
	args: {
		items: [
			...TOPICS.map((item) => ({ ...item, group: "자주 쓰는 것" })),
			...Array.from({ length: 40 }, (_, index) => ({ value: `t${index}`, label: `주제 ${index + 1}`, group: "모두" })),
		],
	},
	play: open,
};

export const States: Story = {
	parameters: PSEUDO,
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{(["lg", "md", "sm"] as const).map((size) => (
				<StateRow
					key={size}
					name={size}
					render={(disabled) => (
						<div style={{ width: 160 }}>
							<Select items={TOPICS} defaultValue="guide" label="주제" size={size} disabled={disabled} />
						</div>
					)}
				/>
			))}
			<StateRow
				name="error"
				render={(disabled) => (
					<div style={{ width: 160 }}>
						<Select items={TOPICS} defaultValue="guide" label="주제" invalid disabled={disabled} />
					</div>
				)}
			/>
		</Sheet>
	),
};
