import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field } from "./field.tsx";
import { Input } from "./input.tsx";

const meta = {
	title: "Components/Field",
	component: Field,
	args: { label: "사이트 이름", help: "검색 결과와 탭에 보이는 이름", children: <Input defaultValue="Monti 블로그" /> },
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Field>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const ErrorState: Story = {
	name: "오류",
	args: {
		label: "주소",
		error: "주소는 영문 소문자와 숫자, 하이픈만 쓸 수 있어요",
		children: <Input defaultValue="post-" />,
	},
};
