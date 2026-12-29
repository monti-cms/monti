import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button, Field, Input } from "../foundation.ts";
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

const heightOf = (element: Element) => element.getBoundingClientRect().height;

export const Rhythm: Story = {
	name: "이름 줄 · 추가 버튼 · 새 이름 칸이 모두 28px이고 틈 없이 이어진다",
	render: (args) => (
		<div className="flex flex-col gap-6">
			<OptionList title="빈 목록" count={0} footer={<OptionAdd>선택지 추가</OptionAdd>} />
			<OptionList title="추가 버튼" count={2} footer={<OptionAdd>선택지 추가</OptionAdd>}>
				<OptionRow {...args} />
				<OptionRow {...args} name="소식" removeLabel="소식 빼기" />
			</OptionList>
			<OptionList
				title="새 이름 칸"
				count={1}
				footer={
					<Field>
						<div className="flex items-center gap-2">
							<Input size="sm" aria-label="선택지 이름" />
							<Button size="sm">추가</Button>
						</div>
					</Field>
				}
			>
				<OptionRow {...args} />
			</OptionList>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const parts = [
			...canvasElement.querySelectorAll('[data-slot="option-row"], [data-slot="option-add"]'),
			canvas.getByRole("textbox"),
			canvas.getByRole("button", { name: "추가" }),
		];
		await expect(parts.map(heightOf)).toEqual(Array(7).fill(28));
		// 제목 아래만 4px이고, 이름이 생겨도 그 아래에 틈이 끼지 않는다.
		const lists = canvas.getAllByRole("region").map((list) => {
			const top = list.getBoundingClientRect().top + heightOf(list.querySelector("h3") as Element);
			return list.getBoundingClientRect().bottom - top;
		});
		await expect(lists).toEqual([4 + 28, 4 + 28 * 3, 4 + 28 * 2]);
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
