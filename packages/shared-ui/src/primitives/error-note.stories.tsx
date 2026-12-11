import type { Meta, StoryObj } from "@storybook/react-vite";
import { ErrorNote } from "./error-note.tsx";
import { TextButton } from "./text-button.tsx";

const meta = {
	title: "Status/ErrorNote",
	component: ErrorNote,
	args: { title: "저장하지 못했습니다", children: "서버에서 키를 찾을 수 없습니다." },
} satisfies Meta<typeof ErrorNote>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const WithActions: Story = {
	args: {
		actions: (
			<>
				<TextButton size="caption" variant="underline">
					다시 불러오기
				</TextButton>
				<TextButton size="caption" variant="underline">
					닫기
				</TextButton>
			</>
		),
	},
};
