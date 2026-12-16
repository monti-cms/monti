import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import { Field } from "./field.tsx";
import { MultiSelect } from "./multi-select.tsx";

const meta = {
	title: "Components/Forms/MultiSelect",
	component: MultiSelect,
	args: {
		options: [
			{ value: "review", label: "리뷰" },
			{ value: "translate", label: "번역" },
			{ value: "design", label: "디자인" },
			{ value: "release", label: "배포" },
		],
		value: ["review", "translate"],
		onValueChange: () => undefined,
		placeholder: "선택",
		"aria-label": "태그",
	},
} satisfies Meta<typeof MultiSelect>;
export default meta;

type Story = StoryObj<typeof meta>;

function MultiSelectDemo({
	disabled = false,
	size = "md",
	invalid = false,
}: {
	disabled?: boolean;
	size?: "md" | "sm";
	invalid?: boolean;
}) {
	const [value, setValue] = useState<string[]>(["review", "translate"]);
	return (
		<div className="w-76">
			<Field label="태그">
				<MultiSelect
					options={[
						{ value: "review", label: "리뷰" },
						{ value: "translate", label: "번역" },
						{ value: "design", label: "디자인" },
						{ value: "release", label: "배포" },
					]}
					value={value}
					onValueChange={setValue}
					placeholder="선택"
					removeLabel={(label) => `${label} 빼기`}
					disabled={disabled}
					size={size}
					invalid={invalid}
					aria-label="태그"
				/>
			</Field>
		</div>
	);
}

function CreatableDemo() {
	const [options, setOptions] = useState([
		{ value: "review", label: "리뷰" },
		{ value: "translate", label: "번역" },
	]);
	const [value, setValue] = useState<string[]>(["review"]);
	return (
		<div className="w-76">
			<Field label="태그">
				<MultiSelect
					options={options}
					value={value}
					onValueChange={setValue}
					placeholder="선택"
					removeLabel={(label) => `${label} 빼기`}
					openLabel="태그 목록 열기"
					createLabel={(name) => `"${name}" 새로 만들기`}
					onCreateOption={(name) => {
						const id = `new-${options.length + 1}`;
						setOptions((prev) => [...prev, { value: id, label: name }]);
						setValue((prev) => [...prev, id]);
					}}
					aria-label="태그"
				/>
			</Field>
		</div>
	);
}

export const Default: Story = {
	name: "기본",
	render: () => <MultiSelectDemo />,
};

export const Creatable: Story = {
	name: "새 값 만들기",
	render: () => <CreatableDemo />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const combo = canvas.getByRole("combobox", { name: "태그" });
		await userEvent.click(combo);
		await userEvent.type(combo, "신규{Enter}");
		await expect(await canvas.findByText("신규")).toBeVisible();
	},
};

export const CreatableWhileComposing: Story = {
	name: "회귀: 한글을 조합하는 중에도 친 글자 그대로 새 값을 만든다",
	render: () => <CreatableDemo />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const combo = canvas.getByRole<HTMLInputElement>("combobox", { name: "태그" });
		await userEvent.click(combo);
		fireEvent.compositionStart(combo);
		for (const value of ["사", "사람"]) {
			fireEvent.input(combo, { target: { value }, inputType: "insertCompositionText", isComposing: true });
		}
		// 조합을 끝내기 전(글자에 밑줄이 남은 때)이다.
		const create = await screen.findByRole("option", { name: '"사람" 새로 만들기' });
		expect(screen.queryByRole("option", { name: "번역" })).toBeNull();

		fireEvent.compositionEnd(combo);
		await userEvent.click(create);
		await expect(await canvas.findByRole("button", { name: "사람 빼기" })).toBeVisible();
		await waitFor(() => expect(combo).toHaveValue(""));
	},
};

const MANY = Array.from({ length: 12 }, (_, index) => ({ value: `t-${index}`, label: `태그 이름 ${index + 1}` }));

export const WrappedChips: Story = {
	name: "칩이 여러 줄",
	render: () => (
		<div className="flex w-76 flex-col gap-4">
			{(["md", "sm"] as const).map((size) => (
				<MultiSelect
					key={size}
					size={size}
					options={MANY}
					value={MANY.map((option) => option.value)}
					onValueChange={() => undefined}
					removeLabel={(label) => `${label} 빼기`}
					openLabel={`${size} 열기`}
					aria-label={size}
				/>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const middle = (rect: DOMRect) => rect.top + rect.height / 2;
		for (const size of ["md", "sm"]) {
			const trigger = canvas.getByRole("button", { name: `${size} 열기` });
			const at = trigger.getBoundingClientRect();
			const chips = [
				...(trigger.parentElement?.querySelectorAll<HTMLElement>('[data-slot="combobox-chip"]') ?? []),
			].map((chip) => chip.getBoundingClientRect());
			expect(new Set(chips.map((rect) => Math.round(rect.top))).size).toBeGreaterThanOrEqual(3);
			// 여는 버튼은 첫 줄 칩과 세로 가운데가 같고, 어느 줄의 칩과도 겹치지 않는다.
			expect(Math.abs(middle(at) - middle(chips[0] as DOMRect))).toBeLessThanOrEqual(1);
			expect(Math.max(...chips.map((rect) => rect.right))).toBeLessThanOrEqual(at.left);
		}
	},
};

export const Disabled: Story = {
	name: "읽기 전용",
	render: () => <MultiSelectDemo disabled />,
};

export const Small: Story = {
	name: "작은 크기",
	render: () => <MultiSelectDemo size="sm" />,
};

export const Invalid: Story = {
	name: "오류",
	render: () => <MultiSelectDemo invalid />,
};
