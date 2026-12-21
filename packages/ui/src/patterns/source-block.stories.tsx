import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { Input, SourceDiff } from "../foundation.ts";
import { MixedSource, PARAGRAPHS, TitleBlock } from "../stories/translation-demo.tsx";
import { SourceBlock, SourceMargin } from "./source-block.tsx";

const meta = {
	title: "Translation/SourceBlock",
	tags: ["autodocs"],
	component: SourceBlock,
	args: { state: "unseen", children: PARAGRAPHS[0] },
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="flex w-120 flex-col gap-3 bg-block px-3 py-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceBlock>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Unseen: Story = {
	name: "확인 안 함",
	args: { onLink: fn(), onExclude: fn() },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "연결" }));
		await expect(args.onLink).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "번역 안 함" }));
		await expect(args.onExclude).toHaveBeenCalledOnce();
	},
};

export const UnseenNoLink: Story = {
	name: "확인 안 함 · 이을 수 없음",
	args: { onExclude: fn() },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "연결" })).toBeDisabled();
	},
};

/** 잇는 중: 글 칸이 고른 면과 1px `primary` 테두리로 서고, `연결` 자리 단추가 켜진 채 `연결 취소`가 된다. `번역 안 함`은 숨는다. */
export const Linking: Story = {
	name: "잇는 중",
	args: { linking: true, onLink: fn(), onExclude: fn() },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		await expect(canvas.queryByRole("button", { name: "번역 안 함" })).toBeNull();
		const cancel = canvas.getByRole("button", { name: "연결 취소" });
		await expect(getComputedStyle(cancel).opacity).toBe("1");
		const content = canvasElement.querySelector('[data-slot="source-block-content"]') as HTMLElement;
		await expect(getComputedStyle(content).boxShadow).not.toBe("none");
		await userEvent.click(cancel);
		await expect(args.onLink).toHaveBeenCalledOnce();
	},
};

/** `연결` → `연결 취소` → `연결`로 바뀌어도 같은 단추라 키보드 초점이 BODY로 빠지지 않는다. */
export const LinkToggleKeepsFocus: Story = {
	name: "연결 · 연결 취소 초점 유지",
	render: function Render() {
		const [linking, setLinking] = useState(false);
		return (
			<SourceBlock state="unseen" linking={linking} onLink={() => setLinking((value) => !value)} onExclude={fn()}>
				{PARAGRAPHS[0]}
			</SourceBlock>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const link = canvas.getByRole("button", { name: "연결" });
		link.focus();
		await userEvent.keyboard("{Enter}");
		const cancel = await canvas.findByRole("button", { name: "연결 취소" });
		await expect(cancel).toBe(link);
		await expect(cancel).toHaveFocus();
		await expect(cancel).toHaveAttribute("aria-pressed", "true");
		await userEvent.keyboard("{Enter}");
		const again = await canvas.findByRole("button", { name: "연결" });
		await expect(again).toHaveFocus();
		await expect(document.activeElement).not.toBe(document.body);
	},
};

/** 왼쪽 자리는 글 칸 첫 줄(제목 · 카드 머리)의 모양에 따라 높이가 바뀌어, 단추가 그 가운데에 선다. */
export const Align: Story = {
	name: "왼쪽 자리 맞춤 · 제목과 카드",
	render: () => (
		<>
			<SourceBlock state="seen" align="title" onReset={fn()}>
				<span className="block text-type-prose-h1">API 키 넣기</span>
			</SourceBlock>
			<SourceBlock state="seen" align="card" onReset={fn()}>
				<div className="flex h-12 items-center rounded-control bg-fill px-3 text-type-label">settings-api-key.png</div>
			</SourceBlock>
		</>
	),
	play: async ({ canvasElement }) => {
		const heights = [...canvasElement.querySelectorAll('[data-slot="source-block-margin"]')].map(
			(node) => node.getBoundingClientRect().height,
		);
		await expect(heights).toEqual([52, 54]);
	},
};

/**
 * 잇따른 목록 · 체크 목록 · 인용 항목(`dense`): 글 칸의 위아래 여백이 2px로 줄고, 왼쪽 자리는 8px 낮은 32px이라
 * 단추가 기본 블록과 같은 자리에서 첫 줄에 맞는다. 원문 칸의 28px 줄 글을 간격 없이 묶으면 글과 글 사이가 편집기처럼 4px이다.
 */
export const Dense: Story = {
	name: "촘촘한 항목 · 목록",
	render: () => (
		<div className="flex flex-col">
			<SourceBlock state="seen" onReset={fn()}>
				{PARAGRAPHS[0]}
			</SourceBlock>
			{PARAGRAPHS.slice(1, 4).map((text) => (
				<SourceBlock key={text} state="seen" dense onReset={fn()}>
					<span>• {text}</span>
				</SourceBlock>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		const contents = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="source-block-content"]')];
		const margins = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="source-block-margin"]')];
		await expect(margins.map((node) => node.getBoundingClientRect().height)).toEqual([40, 32, 32, 32]);
		await expect(contents.map((node) => getComputedStyle(node).paddingTop)).toEqual(["6px", "2px", "2px", "2px"]);
		// 단추 자리의 가운데는 기본 블록과 같은 만큼 글 칸의 첫 줄 위에 선다(첫 줄 가운데에 맞춤).
		const offset = (index: number) => {
			const margin = margins[index]?.getBoundingClientRect();
			const content = contents[index] as HTMLElement;
			const top = content.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(content).paddingTop);
			return Math.round((margin?.top ?? 0) + (margin?.height ?? 0) / 2 - top);
		};
		await expect(offset(1)).toBe(offset(0));
	},
};

export const UnseenTitle: Story = {
	name: "확인 안 함 · 본문 제목",
	render: () => <TitleBlock />,
};

export const Seen: Story = {
	name: "연결함",
	args: { state: "seen", onReset: fn() },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "연결 끊기" }));
		await expect(args.onReset).toHaveBeenCalledOnce();
	},
};

export const SeenActive: Story = {
	name: "연결함 · 커서가 있는 블록",
	args: { state: "seen", active: true, onReset: fn() },
};

export const Excluded: Story = {
	name: "번역 안 함",
	args: { state: "seen", excluded: true, onReset: fn() },
	play: async ({ canvas, canvasElement }) => {
		// 흐려도 읽힌다: 글 칸은 60%로만 흐려진다.
		const content = canvasElement.querySelector('[data-slot="source-block-content"]') as HTMLElement;
		await expect(getComputedStyle(content).opacity).toBe("0.6");
		await expect(canvas.getByRole("group", { name: "번역 안 함" })).toBeVisible();
		await expect(canvas.getByRole("button", { name: "제외 해제" })).toBeEnabled();
	},
};

/** 지금 원문. 바뀐 곳은 카드의 비교에서 본다. */
const CURRENT = "Monti가 모델을 부르려면 API 키가 있어야 한다. 키는 설정 › 연결에서 만든다.";

const CHANGED = (
	<SourceDiff
		parts={[
			{ text: "Monti가 모델을 부르려면 API 키가 있어야 한다. 키는 " },
			{ text: "관리자 화면의 설정", change: "removed" },
			{ text: "설정 › 연결", change: "added" },
			{ text: "에서 만든다." },
		]}
	/>
);

/** `바뀜`을 누르면 글 칸 아래에 비교 카드가 열리고, `확인`을 누르면 확인하고 닫힌다. */
export const OutdatedChanged: Story = {
	name: "원문 바뀜",
	args: { state: "outdated", onConfirm: fn(), children: CURRENT, diff: CHANGED },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "바뀜" }));
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await expect(card).toHaveTextContent("관리자 화면의 설정");
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

export const OutdatedOpen: Story = {
	name: "원문 바뀜 · 카드 열림",
	args: { state: "outdated", defaultOpen: true, onConfirm: fn(), children: CURRENT, diff: CHANGED },
	play: async ({ canvasElement }) => {
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await waitFor(() => expect(card).toBeVisible());
		// 카드는 글 칸 아래, 글 칸의 왼쪽 끝에서 선다.
		const content = canvasElement.querySelector('[data-slot="source-block-content"]');
		const prose = content?.getBoundingClientRect();
		const box = card.getBoundingClientRect();
		await expect(Math.abs(box.left - (prose?.left ?? 0))).toBeLessThan(1);
		await expect(box.top).toBeGreaterThanOrEqual(prose?.bottom ?? 0);
	},
};

/** 원문이 바뀐 블록에 이어진 번역 블록을 고치는 중. 옅은 면은 글 칸에만 깔리고 `바뀜`은 왼쪽 자리에 남는다. */
export const OutdatedActive: Story = {
	name: "원문 바뀜 · 커서가 있는 블록",
	args: { state: "outdated", active: true, onConfirm: fn(), children: CURRENT, diff: CHANGED },
	play: async ({ canvas, canvasElement }) => {
		const block = canvasElement.querySelector('[data-slot="source-block"]');
		const content = canvasElement.querySelector('[data-slot="source-block-content"]');
		if (!(block instanceof HTMLElement) || !(content instanceof HTMLElement)) throw new Error("블록이 없다");
		await expect(getComputedStyle(content).backgroundColor).not.toBe(getComputedStyle(block).backgroundColor);
		const trigger = canvas.getByRole("button", { name: "바뀜" });
		await expect(trigger.getBoundingClientRect().right).toBeLessThanOrEqual(content.getBoundingClientRect().left);
	},
};

/** 왼쪽 자리의 단추와 카드의 단추를 눌러도 번역 편집기(여기서는 바깥 입력칸)의 초점이 남는다. */
export const KeepsFocus: Story = {
	name: "눌러도 편집기 초점 유지",
	args: { onLink: fn(), onConfirm: fn(), onCopy: fn() },
	render: (args) => (
		<>
			<Input aria-label="번역 편집기" defaultValue="Monti needs an API key." />
			<SourceBlock state="unseen" onLink={args.onLink} onExclude={fn()} onCopy={args.onCopy}>
				{PARAGRAPHS[0]}
			</SourceBlock>
			<SourceBlock state="outdated" onConfirm={args.onConfirm} onCopy={args.onCopy} diff={CHANGED}>
				{CURRENT}
			</SourceBlock>
		</>
	),
	play: async ({ args, canvas, userEvent }) => {
		const editor = canvas.getByRole("textbox", { name: "번역 편집기" });
		await userEvent.click(editor);
		await userEvent.click(canvas.getByRole("button", { name: "연결" }));
		await expect(args.onLink).toHaveBeenCalledOnce();
		await expect(editor).toHaveFocus();
		await userEvent.click(canvas.getAllByRole("button", { name: "원문 그대로 넣기" })[0] as HTMLElement);
		await expect(args.onCopy).toHaveBeenCalledOnce();
		await expect(editor).toHaveFocus();
		await userEvent.click(canvas.getByRole("button", { name: "바뀜" }));
		let card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await expect(editor).toHaveFocus();
		await userEvent.click(within(card).getByRole("button", { name: "원문 그대로 넣기" }));
		await expect(args.onCopy).toHaveBeenCalledTimes(2);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await expect(editor).toHaveFocus();
		await userEvent.click(canvas.getByRole("button", { name: "바뀜" }));
		card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await userEvent.click(within(card).getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await expect(editor).toHaveFocus();
	},
};

/**
 * `onCopy`를 주면 모든 상태의 왼쪽 자리 맨 앞(왼쪽)에 `원문 그대로 넣기`가 가리킬 때 선다. 쉴 때의 표시(✓ · ⊘ · `바뀜`)는
 * 그대로 오른쪽 끝에 붙고, 단추가 셋이어도 76px 자리를 넘치지 않는다. 잇는 중에는 `연결 취소`만 남는다.
 */
export const CopyEveryState: Story = {
	name: "원문 그대로 넣기 · 모든 상태",
	args: { onCopy: fn() },
	render: (args) => (
		<>
			<SourceBlock state="unseen" onLink={fn()} onExclude={fn()} onCopy={args.onCopy}>
				{PARAGRAPHS[0]}
			</SourceBlock>
			<SourceBlock state="seen" onReset={fn()} onCopy={args.onCopy}>
				{PARAGRAPHS[1]}
			</SourceBlock>
			<SourceBlock state="seen" excluded onReset={fn()} onCopy={args.onCopy}>
				{PARAGRAPHS[2]}
			</SourceBlock>
			<SourceBlock state="outdated" onConfirm={fn()} onCopy={args.onCopy} diff={CHANGED}>
				{CURRENT}
			</SourceBlock>
			<SourceBlock state="unseen" linking onLink={fn()} onExclude={fn()} onCopy={args.onCopy}>
				{PARAGRAPHS[3]}
			</SourceBlock>
		</>
	),
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const margins = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="source-block-margin"]')];
		const copies = canvas.getAllByRole("button", { name: "원문 그대로 넣기" });
		// 잇는 중인 블록에는 서지 않는다.
		await expect(copies).toHaveLength(4);
		await expect(margins[4]?.querySelector('button[aria-label="원문 그대로 넣기"]') ?? null).toBeNull();
		for (const [index, copy] of copies.entries()) {
			// 맨 앞(왼쪽)에 서고 쉴 때는 숨는다.
			await expect(margins[index]?.firstElementChild).toBe(copy);
			await expect(getComputedStyle(copy).opacity).toBe("0");
			await userEvent.click(copy);
			await expect(args.onCopy).toHaveBeenCalledTimes(index + 1);
		}
		for (const margin of margins) {
			const box = margin.getBoundingClientRect();
			await expect(box.width).toBe(76);
			await expect(margin.scrollWidth).toBeLessThanOrEqual(margin.clientWidth);
			for (const child of margin.children) {
				await expect(child.getBoundingClientRect().left).toBeGreaterThanOrEqual(box.left);
			}
			// 쉴 때의 표시와 마지막 단추는 오른쪽 끝에 붙는다.
			const last = margin.lastElementChild?.getBoundingClientRect().right ?? 0;
			await expect(Math.abs(box.right - last)).toBeLessThan(1);
		}
	},
};

/** `바뀜` 카드의 바닥에서 `확인` 앞의 `원문 그대로 넣기`를 누르면 원문을 넣고 카드가 닫힌다. */
export const OutdatedCopy: Story = {
	name: "원문 바뀜 · 원문 그대로 넣기",
	args: { state: "outdated", onConfirm: fn(), onCopy: fn(), children: CURRENT, diff: CHANGED },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "바뀜" }));
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		const copy = within(card).getByRole("button", { name: "원문 그대로 넣기" });
		const confirm = within(card).getByRole("button", { name: "확인" });
		await expect(copy.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		await userEvent.click(copy);
		await expect(args.onCopy).toHaveBeenCalledOnce();
		await expect(args.onConfirm).not.toHaveBeenCalled();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

/**
 * 왼쪽 자리(`SourceMargin`)만 따로 세운다(본문 렌더러의 여백 · 제목 여백). `revealed`면 가리키지 않아도 숨은 단추가 드러나고
 * 쉴 때의 표시(✓)는 숨는다. `바뀜` 카드는 `anchor`로 준 원문 글 아래 왼쪽 끝에 붙는다.
 */
export const Margin: Story = {
	name: "왼쪽 자리 따로 세우기 · 드러냄과 카드 자리",
	render: function Render() {
		const [anchor, setAnchor] = useState<HTMLParagraphElement | null>(null);
		return (
			<>
				<div data-testid="rest" className="h-10">
					<SourceMargin state="unseen" onLink={fn()} onExclude={fn()} onCopy={fn()} />
				</div>
				<div data-testid="revealed" className="h-10">
					<SourceMargin state="unseen" revealed onLink={fn()} onExclude={fn()} onCopy={fn()} />
				</div>
				<div data-testid="seen" className="h-10">
					<SourceMargin state="seen" revealed onReset={fn()} />
				</div>
				<div className="flex items-start gap-3">
					<div className="h-10">
						<SourceMargin state="outdated" anchor={anchor} defaultOpen onConfirm={fn()} diff={CHANGED} />
					</div>
					<p ref={setAnchor} data-testid="anchor" className="min-w-0 px-2.5 py-1.5 text-type-body">
						{CURRENT}
					</p>
				</div>
			</>
		);
	},
	play: async ({ canvas }) => {
		const opacities = (id: string) =>
			within(canvas.getByTestId(id))
				.getAllByRole("button")
				.map((button) => getComputedStyle(button).opacity);
		await expect(opacities("rest")).toEqual(["0", "0", "0"]);
		await expect(opacities("revealed")).toEqual(["1", "1", "1"]);
		const seen = canvas.getByTestId("seen");
		await expect(getComputedStyle(within(seen).getByRole("button", { name: "연결 끊기" })).opacity).toBe("1");
		await expect(getComputedStyle(seen.querySelector('[aria-hidden="true"]') as HTMLElement).opacity).toBe("0");
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await waitFor(() => expect(card).toBeVisible());
		const prose = canvas.getByTestId("anchor").getBoundingClientRect();
		const box = card.getBoundingClientRect();
		await expect(Math.abs(box.left - prose.left)).toBeLessThan(1);
		await expect(box.top).toBeGreaterThanOrEqual(prose.bottom);
	},
};

/** 모든 상태가 같은 글 칸 폭과 같은 왼쪽 자리를 쓴다: 글 칸은 한 세로선에서 시작하고, 표시와 단추는 왼쪽 자리의 오른쪽 끝에 붙는다. */
export const AllStates: Story = {
	name: "모든 상태 · 왼쪽 자리 맞춤",
	render: () => <MixedSource />,
	play: async ({ canvasElement }) => {
		const contents = [...canvasElement.querySelectorAll('[data-slot="source-block-content"]')].map((node) =>
			node.getBoundingClientRect(),
		);
		await expect(new Set(contents.map((box) => box.width)).size).toBe(1);
		await expect(new Set(contents.map((box) => box.left)).size).toBe(1);
		const margins = [...canvasElement.querySelectorAll('[data-slot="source-block-margin"]')];
		await expect(new Set(margins.map((node) => node.getBoundingClientRect().right)).size).toBe(1);
		const ends = margins
			.filter((node) => node.lastElementChild)
			.map((node) => node.getBoundingClientRect().right - (node.lastElementChild?.getBoundingClientRect().right ?? 0));
		await expect(ends.length).toBeGreaterThan(5);
		await expect(Math.max(...ends.map(Math.abs))).toBeLessThan(1);
	},
};

export const MixedScripts: Story = {
	name: "한글 · 영어 · 아랍어 섞인 글",
	args: {
		state: "unseen",
		onLink: fn(),
		onExclude: fn(),
		children: "Monti의 API 키(API key)는 «مفتاح API» 라고도 부른다. 키는 مرة واحدة فقط 보인다.",
	},
};

export const CodeContent: Story = {
	name: "코드 블록",
	args: {
		state: "seen",
		onReset: fn(),
		children: (
			<pre className="overflow-x-auto rounded-control bg-fill p-3 font-mono text-type-caption">
				MONTI_AI_KEY=sk-monti-xxxxxxxx{"\n"}pnpm monti start
			</pre>
		),
	},
};

export const ImageContent: Story = {
	name: "이미지 블록",
	args: {
		state: "outdated",
		onConfirm: fn(),
		children: (
			<div className="flex flex-col gap-1">
				<div className="flex aspect-video items-center justify-center rounded-control bg-fill text-ink-soft text-type-caption">
					settings-api-key.png
				</div>
				<span className="text-ink-soft text-type-caption">설정 › 연결 화면</span>
			</div>
		),
	},
};

export const LongParagraph: Story = {
	name: "긴 문단",
	args: {
		state: "unseen",
		onLink: fn(),
		onExclude: fn(),
		children: PARAGRAPHS.join(" ").repeat(2),
	},
};
