import type { Meta, StoryObj } from "@storybook/react-vite";
import { ErrorBox } from "./error-box.tsx";

const meta = {
	title: "Status/ErrorBox",
	component: ErrorBox,
	args: { children: "미리보기를 만들 수 없습니다." },
} satisfies Meta<typeof ErrorBox>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LongMessage: Story = {
	args: {
		children:
			"긴 오류 내용도 줄을 바꾸고 긴 낱말을 상자 안에서 나누어 모두 보여 줍니다. diagram-preview-error-that-does-not-fit",
	},
};
