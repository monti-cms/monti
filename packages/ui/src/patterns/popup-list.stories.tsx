import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { FloatingPanel } from "./floating-panel.tsx";
import { PopupList, PopupListItem } from "./popup-list.tsx";

const onSelect = fn();

const meta = {
	title: "Components/Layout/PopupList",
	component: PopupList,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-140 flex-col items-end justify-end bg-frame p-3">
				<Story />
			</div>
		),
	],
	args: { label: "확인할 일", children: null },
	render: (args) => (
		<FloatingPanel surface="floating" height="auto" title="확인할 일" onClose={fn()}>
			<PopupList label={args.label}>
				<PopupListItem label="제목" tag="원문 바뀜" tone="warning" onClick={() => onSelect("title")} />
				<PopupListItem
					label="본문"
					tag="미확인"
					detail="관리 화면에서 API 키를 넣는 길을 처음부터 끝까지 차례로 안내한다."
					onClick={() => onSelect("block")}
				/>
				<PopupListItem label="요약" tag="SEO" detail="요약이 비어 있어요" onClick={() => onSelect("seo")} />
			</PopupList>
		</FloatingPanel>
	),
	beforeEach: () => {
		onSelect.mockClear();
	},
} satisfies Meta<typeof PopupList>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 줄을 누르면 고른다",
	play: async ({ canvas, userEvent }) => {
		const list = canvas.getByRole("list", { name: "확인할 일" });
		await userEvent.click(canvas.getByRole("button", { name: /^본문/ }));
		await expect(onSelect).toHaveBeenCalledWith("block");
		await expect(list.querySelectorAll('[data-slot="popup-list-item"]')).toHaveLength(3);
	},
};
