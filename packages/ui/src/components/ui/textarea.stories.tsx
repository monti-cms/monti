import type { Meta, StoryObj } from "@storybook/react-vite";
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
