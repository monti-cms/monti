import type { Meta, StoryObj } from "@storybook/react-vite";
import { Banner } from "./banner.tsx";
import { TextButton } from "./text-button.tsx";

const meta = {
	title: "Status/Banner",
	component: Banner,
	args: { title: "원문 언어가 바뀌었습니다", meta: "글 24개" },
} satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Warning: Story = {};
export const Failure: Story = {
	args: { title: "저장하지 못했습니다", meta: "다시 불러오세요", tone: "danger", plainMeta: true },
};
export const Neutral: Story = { args: { title: "휴지통에 있는 글입니다", tone: "neutral" } };
export const WithAction: Story = {
	args: {
		children: (
			<TextButton size="caption" variant="underline">
				다시 불러오기
			</TextButton>
		),
	},
};
export const LongText: Story = {
	args: {
		title: "이 페이지의 아주 긴 상태 설명은 남은 공간에서 말줄임표로 줄어듭니다",
		meta: "서버가 응답한 자세한 설명도 함께 줄어듭니다",
	},
};
