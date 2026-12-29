import type { Meta, StoryObj } from "@storybook/react-vite";
import { Lock } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";
import { TooltipProvider } from "../components/ui/tooltip.tsx";
import { IconHint } from "./icon-hint.tsx";

const HINT = "개발 서버에서만 수정할 수 있어요";

const meta = {
	title: "Components/Display/IconHint",
	component: IconHint,
	args: { icon: Lock, label: "읽기 전용", hint: HINT },
	argTypes: { icon: { control: false } },
	decorators: [
		(Story) => (
			<TooltipProvider delay={0}>
				<div className="flex min-h-24 items-end">
					<span className="flex items-center gap-1.5 text-ink text-type-heading">
						사이트
						<Story />
					</span>
				</div>
			</TooltipProvider>
		),
	],
} satisfies Meta<typeof IconHint>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 글자는 보이지 않고 이름과 이유만 화면 낭독기에 남는다. */
export const Default: Story = {
	name: "기본 · 가리키면 이유가 열린다",
	play: async ({ canvas, userEvent }) => {
		const icon = canvas.getByRole("img", { name: "읽기 전용" });
		await expect(canvas.queryByText("읽기 전용")).toBeNull();
		await expect(icon).toHaveAccessibleDescription(HINT);
		await userEvent.hover(icon);
		await waitFor(() => expect(screen.getByText(HINT)).toBeVisible());
	},
};

export const Keyboard: Story = {
	name: "키보드 초점으로 이유가 열린다",
	play: async ({ canvas, userEvent }) => {
		await userEvent.tab();
		const icon = canvas.getByRole("img", { name: "읽기 전용" });
		await expect(icon).toHaveFocus();
		await expect(getComputedStyle(icon).outlineStyle).toBe("solid");
		await waitFor(() => expect(screen.getByText(HINT)).toBeVisible());
	},
};
