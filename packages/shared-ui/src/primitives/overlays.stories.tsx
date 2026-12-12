import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
	Banner,
	Button,
	ConfirmDialog,
	EmptyState,
	ToastProvider,
	Tooltip,
	TooltipProvider,
	useToast,
} from "../index.ts";

const meta: Meta = { title: "Overlays" };
export default meta;

function ToastButtons() {
	const toast = useToast();
	return (
		<div className="sb-row">
			<Button onClick={() => toast.add({ title: "저장했어요" })}>저장 토스트</Button>
			<Button
				onClick={() =>
					toast.add({ title: "글을 휴지통으로 옮겼어요", actionProps: { children: "되돌리기", onClick: () => {} } })
				}
			>
				되돌리기가 있는 토스트
			</Button>
			<Button
				onClick={() => toast.add({ title: "저장하지 못했어요", description: "잠시 뒤 다시 해 보세요.", type: "error" })}
			>
				오류 토스트
			</Button>
		</div>
	);
}

export const Toasts: StoryObj = {
	render: () => (
		<ToastProvider>
			<ToastButtons />
		</ToastProvider>
	),
};

export const Others: StoryObj = {
	render: () => {
		const [open, setOpen] = useState(false);
		return (
			<TooltipProvider>
				<div className="sb-col">
					<Banner>변경 사항이 아직 적용되지 않았어요.</Banner>
					<Banner tone="error">저장하지 못했어요.</Banner>
					<Tooltip label="휴지통으로 옮기기">
						<Button>가리켜 보기</Button>
					</Tooltip>
					<Button variant="danger" onClick={() => setOpen(true)}>
						지우기
					</Button>
					<ConfirmDialog
						open={open}
						onOpenChange={setOpen}
						title="이 글을 지울까요?"
						description="휴지통에서 30일 동안 되살릴 수 있어요."
						confirmLabel="지우기"
						danger
						onConfirm={() => setOpen(false)}
					/>
					<EmptyState
						title="글이 없어요"
						description="첫 글을 써 보세요."
						action={<Button variant="primary">새 글</Button>}
					/>
				</div>
			</TooltipProvider>
		);
	},
};
