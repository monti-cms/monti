import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button, ScrollArea, Textarea } from "../foundation.ts";
import { PARAGRAPHS } from "../stories/translation-demo.tsx";
import { Banner } from "./banner.tsx";
import { DocumentCanvas } from "./document-canvas.tsx";
import { EmptyState } from "./empty-state.tsx";
import { SourceMargin } from "./source-margin.tsx";

const TITLE = "API 키 넣기";

/** 본문 자리: 문단들. 편집기에서는 `BodyEditor`가 이 자리에 선다. */
const BODY = (
	<div className="flex flex-col gap-3 text-ink text-type-body">
		{PARAGRAPHS.map((text) => (
			<p key={text} className="px-2.5 py-1.5">
				{text}
			</p>
		))}
	</div>
);

const heading = <h1 className="break-keep px-2.5 text-ink text-type-prose-h1">{TITLE}</h1>;

const meta = {
	title: "Editor/DocumentCanvas",
	tags: ["autodocs"],
	component: DocumentCanvas,
	parameters: { layout: "fullscreen" },
	args: { title: heading, children: BODY },
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="w-160 bg-block font-sans">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof DocumentCanvas>;
export default meta;

type Story = StoryObj<typeof meta>;

const slot = (root: ParentNode, name: string) => root.querySelector(`[data-slot="${name}"]`) as HTMLElement;
/** 틀(제목 · 본문을 세운 세로 칸)을 감싼 여백 칸. */
const rail = (root: ParentNode) => slot(root, "document-canvas").firstElementChild as HTMLElement;
const column = (root: ParentNode) => slot(root, "document-canvas-title").parentElement as HTMLElement;

/** 칸이 54rem(864px)보다 좁으면 위 64 · 아래 48 · 좌우 56px이라 글이 칸 가운데에 서고, 제목 아래에 옅은 선이 서서 본문과 나뉜다. */
export const Default: Story = {
	name: "기본 · 좁은 칸 (640px)",
	play: async ({ canvasElement }) => {
		const style = getComputedStyle(rail(canvasElement));
		await expect([style.paddingTop, style.paddingBottom, style.paddingLeft, style.paddingRight]).toEqual([
			"64px",
			"48px",
			"56px",
			"56px",
		]);
		await expect(column(canvasElement).getBoundingClientRect().width).toBe(640 - 56 - 56);
		await expect(getComputedStyle(slot(canvasElement, "document-canvas-title")).borderBottomWidth).toBe("1px");
		const title = slot(canvasElement, "document-canvas-title").getBoundingClientRect();
		const body = (column(canvasElement).lastElementChild as HTMLElement).getBoundingClientRect();
		await expect(body.left).toBe(title.left);
		await expect(body.width).toBe(title.width);
	},
};

/** 원문 칸은 왼쪽 96px에 원문 상태 · 단추를 세운다. */
export const SourceGutter: Story = {
	name: "원문 칸 여백 · 좁은 칸 (640px)",
	args: { gutter: "source", titleGutter: <SourceMargin state="unseen" onConfirm={fn()} /> },
	play: async ({ canvasElement }) => {
		const style = getComputedStyle(rail(canvasElement));
		await expect([style.paddingLeft, style.paddingRight]).toEqual(["96px", "32px"]);
		const canvasBox = slot(canvasElement, "document-canvas").getBoundingClientRect();
		const gutter = slot(canvasElement, "document-canvas-title-gutter").getBoundingClientRect();
		await expect(gutter.left).toBeGreaterThanOrEqual(canvasBox.left);
	},
};

/** 칸이 넉넉하면 좌우 여백이 96px로 같아지고, 제목과 본문은 672px 폭으로 가운데에 선다. */
export const Wide: Story = {
	name: "넓은 칸 (1024px)",
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="w-256 bg-block font-sans">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const style = getComputedStyle(rail(canvasElement));
		await expect([style.paddingLeft, style.paddingRight]).toEqual(["96px", "96px"]);
		const box = column(canvasElement).getBoundingClientRect();
		await expect(box.width).toBe(672);
		const root = slot(canvasElement, "document-canvas").getBoundingClientRect();
		await expect(Math.abs(box.left - root.left - (root.right - box.right))).toBeLessThan(1);
	},
};

/** 편집기: 제목 자리에 제목 입력칸이 선다. */
export const Editor: Story = {
	name: "편집기 · 제목 입력칸",
	args: {
		title: (
			<div className="px-2.5">
				<Textarea variant="title" rows={1} defaultValue={TITLE} aria-label="제목" />
			</div>
		),
	},
};

/** 알림은 제목 위, 같은 본문 폭에 선다. */
export const WithBanner: Story = {
	name: "알림 · 제목 위",
	args: {
		banner: (
			<Banner tone="error">
				원문을 불러오지 못했어요
				<Button variant="secondary" size="sm" onClick={fn()}>
					다시 시도
				</Button>
			</Banner>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		const banner = canvas.getByRole("alert").getBoundingClientRect();
		const title = slot(canvasElement, "document-canvas-title").getBoundingClientRect();
		await expect(banner.left).toBe(title.left);
		await expect(banner.width).toBe(title.width);
		await expect(title.top - banner.bottom).toBe(20);
	},
};

/**
 * 제목 여백(`titleGutter`)은 제목 첫 줄(40px)의 가운데, 제목 왼쪽 10px에 서고, 있든 없든 제목과 본문의 자리와 폭은 같다.
 * 위는 여백이 있는 틀, 아래는 없는 틀이다.
 */
export const TitleGutter: Story = {
	name: "제목 여백 · 자리를 밀지 않음",
	args: { gutter: "source" },
	render: (args) => (
		<>
			<div data-testid="with">
				<DocumentCanvas {...args} titleGutter={<SourceMargin state="unseen" onConfirm={fn()} />} />
			</div>
			<div data-testid="without">
				<DocumentCanvas {...args} />
			</div>
		</>
	),
	play: async ({ canvas }) => {
		const withGutter = canvas.getByTestId("with");
		const without = canvas.getByTestId("without");
		const gutter = slot(withGutter, "document-canvas-title-gutter").getBoundingClientRect();
		const title = slot(withGutter, "document-canvas-title").getBoundingClientRect();
		await expect(gutter.height).toBe(40);
		await expect(gutter.top).toBe(title.top);
		await expect(title.left - gutter.right).toBe(10);
		// 여백의 단추는 제목 첫 줄 가운데에 선다.
		const button = withGutter.querySelector("button")?.getBoundingClientRect();
		await expect(Math.abs((button?.top ?? 0) + (button?.height ?? 0) / 2 - (title.top + 20))).toBeLessThan(1);
		// 여백이 있든 없든 제목 · 본문의 왼쪽 끝과 폭이 같다.
		const plain = slot(without, "document-canvas-title").getBoundingClientRect();
		await expect([title.left, title.width]).toEqual([plain.left, plain.width]);
		const body = (column(withGutter).lastElementChild as HTMLElement).getBoundingClientRect();
		const plainBody = (column(without).lastElementChild as HTMLElement).getBoundingClientRect();
		await expect([body.left, body.width, body.top - title.top]).toEqual([
			plainBody.left,
			plainBody.width,
			plainBody.top - plain.top,
		]);
	},
};

/** 본문 대신 서는 안내는 제목 구분선 아래 남은 판의 한가운데에 놓이고, 판이 스크롤되지 않는다. */
export const Centered: Story = {
	name: "본문 가운데 · 빈 글",
	args: { meta: "MDX", centered: true, children: <EmptyState title="아직 내용이 없어요" /> },
	decorators: [
		(Story) => (
			<div className="flex h-160 flex-col">
				<ScrollArea corner="none">
					<Story />
				</ScrollArea>
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const panel = slot(canvasElement, "scroll-area-viewport");
		const { bottom, left, width } = panel.getBoundingClientRect();
		const line = slot(canvasElement, "document-canvas-title").getBoundingClientRect().bottom;
		const notice = slot(canvasElement, "empty").getBoundingClientRect();
		await expect(Math.abs(notice.top + notice.height / 2 - (line + bottom) / 2)).toBeLessThanOrEqual(1);
		await expect(Math.abs(notice.left + notice.width / 2 - (left + width / 2))).toBeLessThanOrEqual(1);
		await expect(panel.scrollHeight).toBe(panel.clientHeight);
	},
};
