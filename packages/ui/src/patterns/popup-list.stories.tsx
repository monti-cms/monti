import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { FloatingPanel } from "./floating-panel.tsx";
import { PopupList, PopupListItem, PopupListSeparator } from "./popup-list.tsx";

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

const LONG_WORD =
	"WithoutAnySpacesSoItCannotBeBrokenAtAWordBoundaryAndKeepsRunningFarPastTheRightEdgeOfTheFloatingPanel";
const LONG_URL = "https://example.dev/a-very-long-path-without-any-break/that-keeps-going/until-it-overflows-the-panel";

export const LongTextStaysInLeftColumn: Story = {
	name: "긴 글 · 이름과 설명은 왼쪽 칸 안에서 줄고 갈래 이름의 칸을 침범하지 않는다",
	render: (args) => (
		<FloatingPanel surface="floating" height="auto" title="확인할 일" onClose={fn()}>
			<PopupList label={args.label}>
				<PopupListItem label={LONG_WORD} tag="원문 바뀜" tone="warning" detail={LONG_WORD} />
				<PopupListItem label="본문 · 할 일 목록" tag="원문 바뀜" tone="warning" detail={LONG_URL} />
				<PopupListSeparator />
				<PopupListItem
					label="본문"
					tag="원문 삭제"
					tone="danger"
					detail="예전 원문에 있었지만 지금은 삭제된 문단이라 번역을 남길지 지울지 골라야 합니다."
				/>
				<PopupListSeparator />
				<PopupListItem label="본문 · 이미지" tag="미확인" />
			</PopupList>
		</FloatingPanel>
	),
	play: async ({ canvas, canvasElement }) => {
		const list = canvas.getByRole("list", { name: "확인할 일" });
		const details = [...list.querySelectorAll<HTMLElement>('[data-slot="popup-list-item-detail"]')];
		await expect(details).toHaveLength(3);
		for (const detail of details) {
			const tag = detail.closest("button")?.querySelector('[data-slot="popup-list-item-tag"]') as HTMLElement;
			await expect(detail.scrollWidth).toBeGreaterThan(detail.clientWidth);
			await expect(detail.getBoundingClientRect().right).toBeLessThanOrEqual(tag.getBoundingClientRect().left - 12);
		}

		const title = canvas.getByRole("heading", { name: "확인할 일" });
		const main = list.querySelector('[data-slot="popup-list-item-main"]') as HTMLElement;
		await expect(main.getBoundingClientRect().left).toBe(title.getBoundingClientRect().left);

		const [separator] = canvas.getAllByRole("separator");
		await expect(separator?.tagName).toBe("LI");
		const panel = canvasElement.querySelector('[data-slot="floating-panel"]') as HTMLElement;
		await expect(getComputedStyle(separator as HTMLElement).backgroundColor).not.toBe(
			getComputedStyle(panel).backgroundColor,
		);
	},
};

export const Selected: Story = {
	name: "고른 줄 · 옆에 펼쳐 둔 줄을 짚어 둔다",
	render: () => (
		<FloatingPanel title="발행 이력" width="sm">
			<PopupList label="발행 이력">
				<PopupListItem label="12월 27일 오후 6:00" tag="최신" detail="v3 · hello" />
				<PopupListItem label="12월 20일 오전 9:12" detail="v2 · hello" selected />
				<PopupListItem label="12월 1일 오전 9:00" detail="v1 · old-hello" />
			</PopupList>
		</FloatingPanel>
	),
	play: async ({ canvas }) => {
		const [latest, selected] = canvas.getAllByRole("button");
		await expect(selected).toHaveAttribute("aria-current", "true");
		await expect(latest).not.toHaveAttribute("aria-current");
		await expect(getComputedStyle(selected as HTMLElement).backgroundColor).not.toBe(
			getComputedStyle(latest as HTMLElement).backgroundColor,
		);
	},
};
