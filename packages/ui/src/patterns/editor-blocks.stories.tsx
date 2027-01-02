import type { Meta, StoryObj } from "@storybook/react-vite";
import { Trash2 } from "lucide-react";
import { expect, screen, waitFor, within } from "storybook/test";
import { Icon } from "../primitives/icon.tsx";
import { hitSize } from "../stories/editor-demo.tsx";
import { MediaDemo, MediaStates, ReadOnlyImage } from "../stories/media-demo.tsx";
import { prefersReducedMotion, withMotion } from "../stories/reduced-motion.ts";
import { BlockBarPlace, BlockBox, BlockImage } from "./block-box.tsx";
import { FileBlockCard, FloatingCard } from "./editor-blocks.tsx";
import { FloatingBar, FloatingBarButton } from "./floating-bar.tsx";

const meta = {
	title: "Editor/MediaBlocks",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const MediaAndFileBlocks: Story = {
	name: "이미지 · 파일 블록",
	beforeEach: withMotion,
	render: () => (
		<div className="flex flex-col gap-4">
			<MediaDemo />
			<MediaStates />
			<ReadOnlyImage />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const image = canvas.getByTestId("image");
		const bar = canvas.getByRole("toolbar", { name: "이미지" });
		// 이미지 바꾸기 버튼은 아이콘만 두고 가리킬 때 말풍선으로 이름을 알린다.
		const change = canvas.getByRole("button", { name: "이미지 바꾸기" });
		await expect(change.textContent?.trim()).toBe("");
		// 올림과 누름은 서서히 바뀐다. 움직임 줄이기에서는 곧바로 바뀐다.
		if (!prefersReducedMotion()) await expect(getComputedStyle(change).transitionProperty).toContain("--state-layer");
		// 막대는 이미지 안에 겹쳐 앞 문단과의 사이를 벌리지 않는다.
		await expect(bar.getBoundingClientRect().top).toBeGreaterThan(image.getBoundingClientRect().top);
		await expect(bar.getBoundingClientRect().right).toBeLessThan(image.getBoundingClientRect().right);

		// 크기는 글쇠로도 바뀌고, 정렬한 쪽은 움직이지 않으므로 그쪽 손잡이가 없다.
		const before = image.getBoundingClientRect().width;
		canvas.getByRole("slider", { name: "오른쪽에서 크기 조절" }).focus();
		await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
		await waitFor(() => expect(Math.round(before - image.getBoundingClientRect().width)).toBe(32));
		await userEvent.click(canvas.getByRole("button", { name: "왼쪽 정렬" }));
		await expect(canvas.queryByRole("slider", { name: "왼쪽에서 크기 조절" })).toBeNull();
		for (const corner of image.querySelectorAll<HTMLElement>('[data-slot="resize-corner"]')) {
			await expect(hitSize(corner)).toBeGreaterThanOrEqual(24);
		}
		// 막대보다 좁은 이미지에서는 막대가 이미지 위로 나간다.
		canvas.getByRole("slider", { name: "오른쪽에서 크기 조절" }).focus();
		await userEvent.keyboard("{Home}");
		await waitFor(() =>
			expect(canvas.getByRole("toolbar", { name: "이미지" }).getBoundingClientRect().bottom).toBeLessThanOrEqual(
				image.getBoundingClientRect().top,
			),
		);
		await userEvent.keyboard("{End}");
		await userEvent.click(canvas.getByRole("button", { name: "가운데 정렬" }));

		// 장식 이미지에는 대체 텍스트 칸이 없다.
		await userEvent.click(within(canvas.getByRole("toolbar", { name: "이미지" })).getByLabelText("이미지 설정"));
		await waitFor(() => expect(screen.getByRole("textbox", { name: "대체 텍스트" })).toBeVisible());
		await expect(screen.getByText("7 / 80")).toBeVisible();
		await userEvent.click(screen.getByRole("switch", { name: "장식 이미지" }));
		await expect(screen.queryByRole("textbox", { name: "대체 텍스트" })).toBeNull();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("switch", { name: "장식 이미지" })).toBeNull());

		// 읽기 전용에서도 대체 텍스트는 읽을 수 있다.
		const readOnly = canvas.getByRole("toolbar", { name: "읽기 전용 이미지" });
		await userEvent.click(within(readOnly).getByRole("button", { name: "이미지 설정" }));
		await waitFor(() => expect(screen.getByRole("textbox", { name: "대체 텍스트" })).toHaveAttribute("readonly"));
		await expect(screen.getByRole("switch", { name: "장식 이미지" })).toHaveAttribute("aria-readonly", "true");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("textbox", { name: "대체 텍스트" })).toBeNull());

		await expect(canvas.getByRole("progressbar", { name: "올리는 중" })).toHaveAttribute("aria-valuenow", "62");
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		await expect(canvas.queryByText("올리지 못했어요")).toBeNull();

		const file = canvas.getByTestId("file");
		await userEvent.hover(file);
		await userEvent.click(canvas.getByText("둑길 지도.pdf"));
		await expect(file).toHaveAttribute("data-selected");
		// 가리키고 있어도 고른 선은 2px 그대로다.
		const line = file.querySelector(':scope > [data-slot="block-box-line"]') as HTMLElement;
		await expect(getComputedStyle(line).boxShadow).toContain("0px 0px 0px 2px");
		await expect(canvas.queryByRole("toolbar", { name: "이미지" })).toBeNull();
		await expect(canvas.getByRole("toolbar", { name: "파일" })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "파일 설정" }));
		await waitFor(() => expect(screen.getByRole("textbox", { name: "표시 이름" })).toHaveValue("둑길 지도.pdf"));
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("textbox", { name: "표시 이름" })).toBeNull());

		// 이름이 길어도 크기는 잘리지 않는다.
		const size = canvas.getByText("DOCX · 128.4 MB");
		await expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
		await expect(size.getBoundingClientRect().right).toBeLessThan(
			canvas.getByTestId("long-file").getBoundingClientRect().right,
		);
		await userEvent.click(canvas.getByRole("img", { name: "해 뜨는 강가" }));
		await expect(canvas.getByRole("toolbar", { name: "이미지" })).toBeVisible();
	},
};

export const DownloadAndFloating: Story = {
	name: "읽기 전용 파일 받기 · 떠 있는 작은 판 · 그림",
	render: () => (
		<div className="flex w-120 flex-col gap-4">
			<FileBlockCard
				name="보고서.pdf"
				meta="PDF · 2.3 MB"
				href="https://example.com/report.pdf"
				downloadName="보고서.pdf"
			/>
			<FloatingCard>
				<span className="text-type-body">링크 고치기</span>
			</FloatingCard>
			<FloatingCard label="글자색">
				<span className="text-type-body">색 고르기</span>
			</FloatingCard>
			<BlockImage src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const link = canvas.getByRole("link", { name: /보고서\.pdf/ });
		await expect([link.getAttribute("download"), link.getAttribute("target")]).toEqual(["보고서.pdf", "_blank"]);
		await userEvent.keyboard("{Shift}");
		link.focus();
		await expect(getComputedStyle(link).outlineStyle).toBe("solid");
		await expect(canvas.getByText("링크 고치기").closest('[data-monti-surface="popover"]')).not.toBeNull();
		// 이름을 준 판만 창이 되고, 초점을 받아도 테두리를 그리지 않는다.
		const [card, ...others] = canvas.getAllByRole("dialog");
		card?.focus();
		await expect([card?.ariaLabel, others, document.activeElement === card]).toEqual(["글자색", [], true]);
	},
};

const barred = (id: string, placement: "inset-top-right" | "inset-bottom-right", lines: string[]) => (
	<div data-testid={id}>
		<BlockBox selected>
			{lines.map((each) => (
				<p key={each} className="m-0 text-type-body">
					{each}
				</p>
			))}
			<BlockBarPlace placement={placement}>
				<FloatingBar label={id}>
					<FloatingBarButton label="지우기">
						<Icon icon={Trash2} />
					</FloatingBarButton>
				</FloatingBar>
			</BlockBarPlace>
		</BlockBox>
	</div>
);

export const BarPlaces: Story = {
	name: "블록 막대가 서는 자리",
	render: () => (
		<div className="flex w-120 flex-col gap-8 p-6">
			{barred("위", "inset-top-right", ["짧은 글", "둘째 줄", "셋째 줄", "넷째 줄"])}
			{barred("아래", "inset-bottom-right", [
				"막대 자리까지 찬 첫 줄이 오른쪽 끝까지 이어지는 글",
				"둘째 줄",
				"셋째 줄",
				"끝",
			])}
			{barred("낮은 위", "inset-top-right", ["한 줄"])}
			{barred("낮은 아래", "inset-bottom-right", ["한 줄"])}
		</div>
	),
	play: async ({ canvas }) => {
		/** 막대와 블록의 위 · 아래 사이. */
		const gaps = (id: string) => {
			const block = canvas.getByTestId(id).getBoundingClientRect();
			const bar = canvas.getByRole("toolbar", { name: id }).getBoundingClientRect();
			return [bar.top - block.top, block.bottom - bar.bottom].map(Math.round);
		};
		await expect([gaps("위")[0], gaps("아래")[1]]).toEqual([8, 8]);
		// 막대보다 낮은 블록에서는 위아래로 똑같이 비어져 나온다.
		for (const id of ["낮은 위", "낮은 아래"]) {
			const [above = 0, below = 0] = gaps(id);
			await expect(above).toBeLessThan(0);
			await expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
		}
	},
};
