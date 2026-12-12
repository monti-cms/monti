import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";
import { Chip } from "../foundation.ts";
import { SearchInput, type SearchInputProps } from "./search-input.tsx";

/** 값을 들고 있는 검색칸. 이야기의 args는 처음 값만 준다. */
function StatefulSearchInput({ value: initial, onValueChange, ...props }: SearchInputProps) {
	const [value, setValue] = useState(initial);
	return (
		<SearchInput
			{...props}
			value={value}
			onValueChange={(next) => {
				setValue(next);
				onValueChange(next);
			}}
		/>
	);
}

const meta = {
	title: "Patterns/SearchInput",
	component: SearchInput,
	render: (args) => <StatefulSearchInput {...args} />,
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
	args: { value: "", onValueChange: () => {}, placeholder: "글 찾기", size: "lg" },
} satisfies Meta<typeof SearchInput>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "빈 칸" };

export const WithValue: Story = {
	name: "값 있음",
	args: { value: "api 키" },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "지우기" }));
		await expect(canvas.getByRole("searchbox", { name: "글 찾기" })).toHaveValue("");
		await expect(canvas.queryByRole("button", { name: "지우기" })).toBeNull();
	},
};

export const WithFilters: Story = {
	name: "고르기 칸과 함께",
	args: {
		filters: (
			<>
				<Chip>전체</Chip>
				<Chip>모든 폴더</Chip>
			</>
		),
	},
};

export const Medium: Story = {
	name: "보통 크기",
	args: { size: "md", placeholder: "찾기" },
};
