import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { forced } from "../stories/kit.tsx";
import { SearchBox, type SearchBoxProps } from "./search-box.tsx";

function Controlled(props: Omit<SearchBoxProps, "onValueChange">) {
	const [value, setValue] = useState(props.value);
	return <SearchBox {...props} value={value} onValueChange={setValue} />;
}

const meta = {
	title: "Inputs/SearchBox",
	component: SearchBox,
	args: { value: "봄", label: "글 찾기", placeholder: "글 찾기", clearLabel: "검색어 지우기", onValueChange: () => {} },
	render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof SearchBox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hover: Story = { parameters: forced("hover") };
export const FocusVisible: Story = { parameters: forced("focusVisible") };
export const Pressed: Story = { parameters: forced("active") };
/** 빈 칸: ×는 숨지만 자리를 지켜 끝의 간격이 같다. */
export const EmptyValue: Story = { args: { value: "" } };
export const LongValue: Story = { args: { value: "봄 신상품 안내와 배송 교환 환불 규칙을 함께 찾기" } };
export const FullWidth: Story = { args: { width: "full" } };
