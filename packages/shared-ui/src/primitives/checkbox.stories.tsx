import type { Meta, StoryObj } from "@storybook/react-vite";
import { forced, PSEUDO, Sheet, Stack, StateRow } from "../stories/kit.tsx";
import { Checkbox } from "./choice.tsx";

const meta = {
	title: "Choices/Checkbox",
	component: Checkbox,
	args: { label: "목록에 보이기", defaultChecked: true },
	argTypes: { height: { control: "inline-radio", options: ["lg", "md", "sm"] } },
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

const trio = (args: Story["args"]) => (
	<Stack gap={8}>
		<Checkbox {...args} label="꺼짐" defaultChecked={false} />
		<Checkbox {...args} label="켜짐" defaultChecked />
		<Checkbox {...args} label="일부" indeterminate />
	</Stack>
);

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover"), render: trio };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: trio };
export const Pressed: Story = { parameters: forced("active"), render: trio };
export const Disabled: Story = { args: { disabled: true }, render: trio };
/** 틀린 선택: 빨간 테와 빨간 고리를 가리킬 때도 포커스에서도 지킨다. */
export const WithError: Story = { args: { invalid: true }, render: trio };
/** 더는 바꿀 수 없는 선택: 흐리지 않고 회색으로 채운다. */
export const ReadOnly: Story = { args: { readOnly: true }, render: trio };
export const WithDescriptionAndNote: Story = {
	args: { label: "게시글", description: "본문이 있는 글", note: "148 posts" },
};
export const LongLabel: Story = {
	args: { label: "이 컬렉션의 모든 글을 검색 결과와 사이트 지도에서 빼고, 공유 카드에도 보이지 않게 하기" },
	decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
};
export const WithoutLabel: Story = { args: { label: undefined, "aria-label": "행 고르기" } };

export const States: Story = {
	parameters: PSEUDO,
	render: () => (
		<Sheet columns={["rest", "hover", "focus-visible", "pressed", "disabled"]}>
			{(
				[
					["off", { defaultChecked: false }],
					["on", { defaultChecked: true }],
					["mixed", { indeterminate: true }],
					["error", { invalid: true }],
				] as const
			).map(([name, props]) => (
				<StateRow
					key={name}
					name={name}
					render={(disabled) => <Checkbox label="보이기" disabled={disabled} {...props} />}
				/>
			))}
		</Sheet>
	),
};
