import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Textarea } from "./textarea.tsx";

const meta = {
	title: "Components/Forms/Textarea",
	component: Textarea,
	args: {
		"aria-label": "말투와 규칙",
		defaultValue: "'~다'체로 쓴다. 한 문장은 짧게.\n코드 이름과 제품 이름은 그대로 둔다.",
	},
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Textarea>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

/** `grow={false}`면 긴 글도 `rows`만큼의 높이 안에서 스크롤된다. */
export const FixedRows: Story = {
	name: "높이 고정",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Textarea {...args} grow={false} rows={2} aria-label="짧은 글" defaultValue="한 줄" />
			<Textarea
				{...args}
				grow={false}
				rows={2}
				aria-label="긴 글"
				defaultValue={Array.from({ length: 20 }, (_, index) => `${index + 1}번째 줄`).join("\n")}
			/>
		</div>
	),
	play: async ({ canvas }) => {
		const short = canvas.getByRole("textbox", { name: "짧은 글" });
		const long = canvas.getByRole("textbox", { name: "긴 글" });
		// 두 줄(22px씩) + 위아래 여백 20px + 테두리 2px.
		await expect([short.offsetHeight, long.offsetHeight]).toEqual([66, 66]);
		await expect(short.scrollHeight).toBe(short.clientHeight);
		await expect(long.scrollHeight).toBeGreaterThan(long.clientHeight);
	},
};

export const Caption: Story = {
	name: "이미지 설명",
	args: { variant: "caption", rows: 1, "aria-label": "이미지 설명", defaultValue: "둑길 북쪽 끝, 오전 일곱 시" },
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Textarea {...args} aria-invalid />
			<Textarea {...args} disabled />
		</div>
	),
};
