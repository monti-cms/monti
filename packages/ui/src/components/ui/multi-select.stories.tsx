import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Field } from "./field.tsx";
import { MultiSelect } from "./multi-select.tsx";

const meta = {
	title: "Foundation/MultiSelect",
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

function MultiSelectDemo({ disabled = false }: { disabled?: boolean }) {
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

export const Disabled: Story = {
	name: "읽기 전용",
	render: () => <MultiSelectDemo disabled />,
};
