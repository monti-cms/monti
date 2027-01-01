import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button } from "./button.tsx";
import { Field } from "./field.tsx";
import { FieldSource } from "./field-source.tsx";
import { Input } from "./input.tsx";
import { Textarea } from "./textarea.tsx";

const meta = {
	title: "Components/Forms/Field",
	component: Field,
	args: { label: "사이트 이름", help: "검색 결과와 탭에 보이는 이름", children: <Input defaultValue="Monti 블로그" /> },
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Field>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const WithoutControl: Story = {
	name: "회귀: 버튼만 든 칸의 이름은 가리킬 칸이 없는 라벨로 서지 않는다",
	args: { label: "대표 이미지", help: undefined, htmlLabel: false, children: <Button>미디어 선택</Button> },
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("대표 이미지")).toBeVisible();
		await expect(canvasElement.querySelector("label")).toBeNull();
	},
};

export const ErrorState: Story = {
	name: "오류",
	args: {
		label: "주소",
		error: "주소는 영문 소문자와 숫자, 하이픈만 쓸 수 있어요",
		children: <Input defaultValue="post-" />,
	},
};

export const OverLimit: Story = {
	name: "글자 수가 한도를 넘음",
	args: {
		label: "제목",
		help: undefined,
		trail: "12 / 10",
		trailTone: "danger",
		children: <Input defaultValue="열 글자를 넘긴 긴 제목" />,
	},
	play: async ({ canvas, canvasElement }) => {
		const danger = document.createElement("span");
		danger.className = "text-danger";
		canvasElement.append(danger);
		const counter = getComputedStyle(canvas.getByText("12 / 10"));
		await expect([counter.color, counter.fontVariantNumeric]).toEqual([getComputedStyle(danger).color, "tabular-nums"]);
		danger.remove();
	},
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

/** 이름 줄: [이름] [고리] [바뀜] … [거절 | 수락]. 원문 단추는 이름 밖이라 눌러도 칸에 초점이 가지 않고, 줄 높이는 16px 그대로다. */
export const WithSourceAndProposal: Story = {
	name: "원문 단추 · AI 제안 (300px)",
	args: {
		label: "요약",
		help: undefined,
		proposal: { onAccept: fn(), onReject: fn() },
		source: (
			<FieldSource state="outdated" name="요약" onConfirm={fn()}>
				API 키를 넣는 방법.
			</FieldSource>
		),
		children: <Textarea defaultValue="How to add an API key." />,
	},
	decorators: [(Story) => <div className="w-75">{Story()}</div>],
	play: async ({ canvas, canvasElement, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "요약 바뀜" });
		const reject = canvas.getByRole("button", { name: "요약 거절" });
		await expect(trigger.getBoundingClientRect().right).toBeLessThan(reject.getBoundingClientRect().left);
		const row = (canvasElement.querySelector('[data-slot="field-label"]') as HTMLElement).parentElement as HTMLElement;
		await expect(row.getBoundingClientRect().height).toBe(16);
		await userEvent.click(trigger);
		await expect(canvas.getByRole("textbox", { name: "요약" })).not.toHaveFocus();
	},
};
