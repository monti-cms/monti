import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eye, PanelRight } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Button, Icon, StatusDot } from "../foundation.ts";
import { EditorTopbar } from "./editor-topbar.tsx";
import { LocaleBadge } from "./locale-badge.tsx";

const meta = {
	title: "Patterns/EditorTopbar",
	component: EditorTopbar,
	parameters: { layout: "fullscreen" },
	args: {
		onBack: fn(),
		title: "API 키 넣기",
		meta: (
			<>
				<StatusDot status="changed" />
				<LocaleBadge
					locales={[
						{ code: "KO", status: "changed" },
						{ code: "EN", status: "published" },
					]}
				/>
			</>
		),
		actions: (
			<>
				<Button variant="quiet" size="sm">
					<Icon icon={Eye} />
					미리보기
				</Button>
				<Button variant="primary" size="sm">
					발행
				</Button>
				<Button variant="quiet" size="sm" iconOnly aria-label="속성 패널 열기">
					<Icon icon={PanelRight} />
				</Button>
			</>
		),
	},
} satisfies Meta<typeof EditorTopbar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "글 목록" }));
		await expect(args.onBack).toHaveBeenCalledOnce();
	},
};

export const TitleOnly: Story = {
	name: "제목만",
	args: { onBack: undefined, meta: undefined, actions: undefined },
};
