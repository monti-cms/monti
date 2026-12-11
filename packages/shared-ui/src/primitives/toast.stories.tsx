import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect } from "react";
import { Button } from "./button.tsx";
import { Toaster, toast } from "./toast.tsx";

const meta = { title: "Status/Toast", component: Toaster } satisfies Meta<typeof Toaster>;
export default meta;
type Story = StoryObj<typeof meta>;
function Preview({
	tone = "default",
	action = false,
	many = false,
}: {
	tone?: "default" | "error";
	action?: boolean;
	many?: boolean;
}) {
	useEffect(() => {
		const ids = ["preview-toast-1", "preview-toast-2", "preview-toast-3"];
		toast.dismiss();
		const options = {
			id: ids[0],
			duration: Number.POSITIVE_INFINITY,
			...(action ? { action: { label: "보기", onClick: () => {} } } : {}),
		};
		if (tone === "error") toast.error("저장하지 못했습니다", options);
		else toast("저장했습니다", options);
		if (many) {
			toast("다음 항목을 계속 처리합니다", { id: ids[1], duration: Number.POSITIVE_INFINITY });
			toast("휴지통으로 보냈습니다", { id: ids[2], duration: Number.POSITIVE_INFINITY });
		}
		return () => toast.dismiss();
	}, [tone, action, many]);
	return (
		<>
			<Button onClick={() => toast.dismiss()}>닫기</Button>
			<Toaster />
		</>
	);
}
export const Default: Story = { render: () => <Preview /> };
export const WithAction: Story = { render: () => <Preview action /> };
export const Failure: Story = { render: () => <Preview tone="error" /> };
export const Many: Story = { render: () => <Preview many /> };
