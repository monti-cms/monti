import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { RowGrip } from "./field-list.tsx";
import { OptionAdd, OptionList, OptionRow } from "./option-list.tsx";

const meta = {
	title: "Components/Data/OptionList",
	component: OptionRow,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="w-85 bg-block p-5">
				<Story />
			</div>
		),
	],
	args: {
		name: "공지",
		removeLabel: "공지 빼기",
		onRemove: fn(),
		grip: <RowGrip place="inline" label="공지 순서 바꾸기" />,
	},
} satisfies Meta<typeof OptionRow>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 이름과 추가 글자가 같은 선에 선다",
	render: (args) => (
		<OptionList title="선택지" count={2} footer={<OptionAdd>선택지 추가</OptionAdd>}>
			<OptionRow {...args} />
			<OptionRow {...args} name="소식" removeLabel="소식 빼기" drop="after" />
		</OptionList>
	),
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "공지 빼기" }));
		await expect(args.onRemove).toHaveBeenCalledOnce();
		const add = canvas.getByRole("button", { name: "선택지 추가" });
		const text = document.createRange();
		text.selectNodeContents(add.lastChild as Node);
		await expect(text.getBoundingClientRect().left).toBe(canvas.getByText("공지").getBoundingClientRect().left);
	},
};

export const LastOne: Story = {
	name: "하나 남은 이름은 뺄 수 없다",
	args: { fixed: true },
	render: (args) => (
		<OptionList title="분기" count={1}>
			<OptionRow {...args} />
		</OptionList>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "공지 빼기" })).toBeDisabled();
	},
};
