import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";
import { Button, Input } from "../foundation.ts";
import { Dialog } from "./dialog.tsx";

const meta = {
	title: "Patterns/Dialog",
	component: Dialog,
	// 열린 대화상자가 문서 쪽 전체를 덮지 않게 이야기마다 제 틀에 그린다.
	parameters: { docs: { story: { inline: false, iframeHeight: 360 } } },
	args: {
		defaultOpen: true,
		title: "폴더 이름 바꾸기",
		description: "새 이름은 이 폴더의 모든 글에 바로 쓰여요.",
		actions: (
			<>
				<Button variant="quiet">취소</Button>
				<Button variant="primary">바꾸기</Button>
			</>
		),
	},
} satisfies Meta<typeof Dialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async () => {
		await waitFor(() => expect(screen.getByRole("dialog", { name: "폴더 이름 바꾸기" })).toBeVisible());
	},
};

export const WithContent: Story = {
	name: "입력칸과 함께",
	args: { description: undefined, children: <Input aria-label="폴더 이름" defaultValue="안내" /> },
};
