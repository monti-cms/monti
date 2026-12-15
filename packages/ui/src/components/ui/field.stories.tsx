import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Field } from "./field.tsx";
import { Input } from "./input.tsx";
import { Textarea } from "./textarea.tsx";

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

export const AiProposed: Story = {
	name: "AI가 제안함",
	args: { ai: true },
	play: async ({ canvas }) => {
		// 고리는 칸의 이름을 바꾸지 않고 설명으로만 읽힌다.
		const input = canvas.getByRole("textbox", { name: "사이트 이름" });
		await expect(input).toHaveAccessibleDescription("Monti가 제안한 값 검색 결과와 탭에 보이는 이름");
	},
};

export const AiProposedError: Story = {
	name: "AI가 제안한 값이 오류",
	args: {
		...ErrorState.args,
		ai: true,
	},
};

export const AiProposedLongLabel: Story = {
	name: "AI가 제안함 · 긴 라벨",
	args: { ai: true, label: "검색 결과와 브라우저 탭, 공유 카드에 함께 보이는 사이트의 이름" },
};

export const MultiLine: Story = {
	name: "여러 줄 칸",
	args: {
		label: "요약",
		help: undefined,
		error: "요약은 160자까지 쓸 수 있어요",
		children: <Textarea defaultValue="관리 화면에서 API 키를 넣는 길을 안내한다." />,
	},
	play: async ({ canvas }) => {
		const area = canvas.getByRole("textbox", { name: "요약" });
		await expect(area).toBeInvalid();
		await expect(area).toHaveAccessibleDescription("요약은 160자까지 쓸 수 있어요");
	},
};
