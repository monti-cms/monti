import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Chip } from "./chip.tsx";

const meta = { title: "Status/Chip", component: Chip, args: { children: "상태: 발행됨" } } satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Removable: Story = { args: { onRemove: () => {}, removeLabel: "상태 조건 빼기" } };
export const Small: Story = { args: { size: "sm", children: "리액트" } };
export const Disabled: Story = { args: { disabled: true, onRemove: () => {} } };
export const Proposal: Story = { args: { proposal: true, children: "프론트엔드" } };
export const LongLabel: Story = { args: { children: "검색 결과와 공유 카드에 보일 이 글의 짧은 설명" } };
export const Removes: Story = {
	render: function Render() {
		const [visible, setVisible] = useState(true);
		return visible ? (
			<Chip onRemove={() => setVisible(false)} removeLabel="발행 상태 조건 빼기">
				상태: 발행됨
			</Chip>
		) : (
			<span>조건 없음</span>
		);
	},
};
