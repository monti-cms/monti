import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Stack } from "../stories/kit.tsx";
import { Button } from "./button.tsx";
import { Field, Label } from "./field.tsx";
import { Input, SecretInput, Textarea } from "./input.tsx";
import { Select } from "./select.tsx";
import { TextButton } from "./text-button.tsx";

const meta = {
	title: "Inputs/Field",
	component: Field,
	args: { label: "제목", children: <Input defaultValue="봄 신상품 안내" /> },
	decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDescription: Story = {
	args: { label: "비밀번호", description: "10자 이상", children: <SecretInput kind="password" defaultValue="" /> },
};
/** 오류 한 줄: 설명이 있던 자리에서 오류로 바뀌고, 칸 아래의 것이 움직이지 않는다. */
export const WithError: Story = {
	args: {
		label: "주소",
		error: "이미 쓰는 주소입니다. 다른 주소를 쓰세요.",
		children: <Input mono defaultValue="spring" />,
	},
};
export const Required: Story = { args: { required: true } };
export const Disabled: Story = { args: { disabled: true, children: <Input defaultValue="봄 신상품 안내" disabled /> } };
export const LabelAction: Story = {
	args: {
		labelAction: (
			<TextButton size="caption" variant="underline">
				되돌리기
			</TextButton>
		),
	},
};
export const LongLabel: Story = { args: { label: "검색 결과와 공유 카드에 보일 이 글의 짧은 설명" } };
export const StandaloneLabel: Story = {
	render: () => (
		<Stack gap={8}>
			<Label htmlFor="sb-name" required>
				이름
			</Label>
			<Input id="sb-name" />
		</Stack>
	),
};

/** 보내 보면: 오류가 떠도 아래의 버튼이 움직이지 않는다(오류 줄의 자리를 지킨다, `error={null}`). */
export const ErrorDoesNotShift: Story = {
	render: function Render() {
		const [error, setError] = useState<string | null>(null);
		return (
			<Stack>
				<Field label="이름" error={error}>
					<Input defaultValue="" />
				</Field>
				<Field label="요약" description="검색 결과에 보입니다." error={null}>
					<Textarea />
				</Field>
				<Field label="주제" error={null}>
					<Select items={[{ value: "guide", label: "안내" }]} placeholder="고르기…" />
				</Field>
				<Button onClick={() => setError(error ? null : "이 칸을 채워 주세요.")}>보내기</Button>
			</Stack>
		);
	},
};
