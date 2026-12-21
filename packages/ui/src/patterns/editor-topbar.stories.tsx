import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eye, PanelRight, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Button, Icon, StatusDot } from "../foundation.ts";
import { EditorTopbar } from "./editor-topbar.tsx";

const meta = {
	title: "Editor/EditorTopbar",
	component: EditorTopbar,
	parameters: { layout: "fullscreen" },
	args: {
		onBack: fn(),
		title: "API 키 넣기",
		meta: <StatusDot status="changed" />,
		actions: (
			<>
				<Button variant="quiet" size="sm">
					<Icon icon={Eye} />
					미리보기
				</Button>
				<Button variant="brand" size="sm">
					발행하기
				</Button>
				<Button variant="quiet" iconOnly aria-label="속성 패널 열기">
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

/** 초안 편집: 되돌리기 · 다시 실행은 저장 시각 바로 뒤, 할 일 버튼들보다 앞에 붙어 선다. 할 것이 없으면 흐려진다. */
function DraftTopbar() {
	const [step, setStep] = useState(1);
	const moves = [
		{ label: "되돌리기", icon: Undo2, to: step - 1, disabled: step === 0 },
		{ label: "다시 실행", icon: Redo2, to: step + 1, disabled: step === 1 },
	];
	return (
		<EditorTopbar
			onBack={() => {}}
			title="API 키 넣기"
			meta={<StatusDot status="draft" />}
			actions={
				<>
					<span className="me-1 text-ink-soft text-type-caption">저장됨</span>
					<div className="flex items-center">
						{moves.map(({ label, icon, to, disabled }) => (
							<Tooltip key={label} label={label}>
								<Button variant="quiet" iconOnly aria-label={label} disabled={disabled} onClick={() => setStep(to)}>
									<Icon icon={icon} />
								</Button>
							</Tooltip>
						))}
					</div>
					<Tooltip label="미리보기">
						<Button variant="quiet" iconOnly aria-label="미리보기">
							<Icon icon={Eye} />
						</Button>
					</Tooltip>
					<Tooltip label="글 설정">
						<Button variant="quiet" iconOnly aria-label="글 설정">
							<Icon icon={PanelRight} />
						</Button>
					</Tooltip>
					<Button variant="brand">발행하기</Button>
				</>
			}
		/>
	);
}

export const DraftUndoRedo: Story = {
	name: "초안 · 되돌리기와 다시 실행",
	render: () => <DraftTopbar />,
	play: async ({ canvas, userEvent }) => {
		const undo = canvas.getByRole("button", { name: "되돌리기" });
		const redo = canvas.getByRole("button", { name: "다시 실행" });
		await expect(undo).toBeEnabled();
		await expect(redo).toBeDisabled();
		await userEvent.click(undo);
		await expect(undo).toBeDisabled();
		await expect(redo).toBeEnabled();
	},
};

/** 좁은 줄: 할 일 버튼이 자리를 다 가져가도 제목은 48px 아래로 줄지 않는다. */
export const Narrow: Story = {
	name: "좁은 줄 · 제목 지킴",
	args: { title: "API 키를 만들고 서버의 환경 변수에 넣는 방법" },
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
	play: async ({ canvas }) => {
		const title = canvas.getByRole("heading", { name: "API 키를 만들고 서버의 환경 변수에 넣는 방법" });
		await expect(title.getBoundingClientRect().width).toBeGreaterThanOrEqual(48);
	},
};
