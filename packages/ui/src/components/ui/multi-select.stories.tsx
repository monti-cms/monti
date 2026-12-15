import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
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
