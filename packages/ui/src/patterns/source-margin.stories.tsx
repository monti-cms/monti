import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { Input, SourceDiff } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { PARAGRAPHS, ProseFace } from "../stories/translation-demo.tsx";
import { SourceMargin, type SourceMarginProps } from "./source-margin.tsx";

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

/**
 * 부르는 쪽(본문 렌더러 · `DocumentCanvas`의 제목 여백)처럼 원문 글 왼쪽 10px에 여백 자리를 세운다. 자리의 높이는 글 첫 줄
 * (본문 22px, 제목 40px)이라 단추가 첫 줄 가운데에 서고, 글을 가리키면 `revealed`를 켜며, 글을 `바뀜` 카드의 `anchor`로 준다.
 */
function Block({ title = false, ...margin }: SourceMarginProps & { title?: boolean }) {
	const [anchor, setAnchor] = useState<HTMLParagraphElement | null>(null);
	const [hovered, setHovered] = useState(false);
	const seen = margin.state === "seen";
	const text = title ? "API 키 넣기" : margin.state === "outdated" ? CURRENT : PARAGRAPHS[0];
	return (
		<div
			data-testid="block"
			className="flex items-start gap-2.5"
			onPointerEnter={() => setHovered(true)}
			onPointerLeave={() => setHovered(false)}
		>
			<div className={cn("flex-none", title ? "h-10" : "h-5.5")}>
				<SourceMargin {...margin} revealed={margin.revealed || hovered} anchor={anchor} />
			</div>
			<p
				ref={setAnchor}
				className={cn(
					"relative isolate min-w-0 flex-1 break-keep",
					title ? "text-type-prose-h1" : "text-type-body",
					seen ? "text-ink-soft" : "text-ink",
					seen && margin.excluded && "opacity-60",
				)}
			>
				{margin.linking ? <ProseFace linking /> : null}
				{text}
			</p>
		</div>
	);
}

const meta = {
	title: "Translation/SourceMargin",
	tags: ["autodocs"],
	component: SourceMargin,
	args: { state: "unseen" },
	render: (args) => <Block {...args} />,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="flex w-120 flex-col gap-4 bg-block px-3 py-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceMargin>;
export default meta;

type Story = StoryObj<typeof meta>;

const margins = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-slot="source-block-margin"]')];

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

/** 연결도 제외도 없는 블록(본문 제목)에는 `확인` 하나가 선다. 자리는 제목 첫 줄(40px)이다. */
export const UnseenTitle: Story = {
	name: "확인 안 함 · 본문 제목",
	args: { onConfirm: fn() },
	render: (args) => <Block {...args} title />,
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByRole("button", { name: "연결" })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

/** 잇는 중: `연결` 자리 단추가 켜진 채 `연결 취소`가 되어 늘 보이고, `번역 안 함`은 숨는다. 글의 면과 테두리는 부르는 쪽이 깐다. */
export const Linking: Story = {
	name: "잇는 중",
	args: { linking: true, onLink: fn(), onExclude: fn() },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByRole("button", { name: "번역 안 함" })).toBeNull();
		const cancel = canvas.getByRole("button", { name: "연결 취소" });
		await expect(getComputedStyle(cancel).opacity).toBe("1");
		await expect(cancel).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(cancel);
		await expect(args.onLink).toHaveBeenCalledOnce();
	},
};

/** `연결` → `연결 취소` → `연결`로 바뀌어도 같은 단추라 키보드 초점이 BODY로 빠지지 않는다. */
export const LinkToggleKeepsFocus: Story = {
	name: "연결 · 연결 취소 초점 유지",
	render: function Render() {
		const [linking, setLinking] = useState(false);
		return <Block state="unseen" linking={linking} onLink={() => setLinking((value) => !value)} onExclude={fn()} />;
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

export const Seen: Story = {
	name: "연결함",
	args: { state: "seen", onReset: fn() },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "연결 끊기" }));
		await expect(args.onReset).toHaveBeenCalledOnce();
	},
};

/** 번역 안 함: 쉴 때 흐린 금지 표시가 서고, 가리키면 같은 자리에서 `제외 해제`가 된다. */
export const Excluded: Story = {
	name: "번역 안 함",
	args: { state: "seen", excluded: true, onReset: fn() },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const rest = canvasElement.querySelector('[data-slot="source-block-margin"] [aria-hidden="true"]') as HTMLElement;
		await expect(getComputedStyle(rest).opacity).toBe("1");
		await userEvent.click(canvas.getByRole("button", { name: "제외 해제" }));
		await expect(args.onReset).toHaveBeenCalledOnce();
	},
};

/** `바뀜`을 누르면 원문 글 아래에 비교 카드가 열리고, `확인`을 누르면 확인하고 닫힌다. */
export const OutdatedChanged: Story = {
	name: "원문 바뀜",
	args: { state: "outdated", onConfirm: fn(), diff: CHANGED },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "바뀜" }));
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await expect(card).toHaveTextContent("관리자 화면의 설정");
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

/** 카드는 `anchor`로 준 원문 글 아래, 그 글의 왼쪽 끝에 붙는다. */
export const OutdatedOpen: Story = {
	name: "원문 바뀜 · 카드 열림",
	args: { state: "outdated", defaultOpen: true, onConfirm: fn(), diff: CHANGED },
	play: async ({ canvasElement }) => {
		const card = await screen.findByRole("dialog", { name: "원문이 바뀌었어요" });
		await waitFor(() => expect(card).toBeVisible());
		// 카드는 95%에서 커지며 열린다. 다 열린 뒤에 잰다.
		await waitFor(async () => {
			const prose = (canvasElement.querySelector("p") as HTMLElement).getBoundingClientRect();
			const box = card.getBoundingClientRect();
			await expect(Math.abs(box.left - prose.left)).toBeLessThan(1);
			await expect(box.top).toBeGreaterThanOrEqual(prose.bottom);
		});
	},
};

/** `바뀜` 카드의 바닥에서 `확인` 앞의 `원문 그대로 넣기`를 누르면 원문을 넣고 카드가 닫힌다. */
export const OutdatedCopy: Story = {
	name: "원문 바뀜 · 원문 그대로 넣기",
	args: { state: "outdated", onConfirm: fn(), onCopy: fn(), diff: CHANGED },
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

/** 여백의 단추와 카드의 단추를 눌러도 번역 편집기(여기서는 바깥 입력칸)의 초점이 남는다. */
export const KeepsFocus: Story = {
	name: "눌러도 편집기 초점 유지",
	args: { onLink: fn(), onConfirm: fn(), onCopy: fn() },
	render: (args) => (
		<>
			<Input aria-label="번역 편집기" defaultValue="Monti needs an API key." />
			<Block state="unseen" onLink={args.onLink} onExclude={fn()} onCopy={args.onCopy} />
			<Block state="outdated" onConfirm={args.onConfirm} onCopy={args.onCopy} diff={CHANGED} />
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
 * `onCopy`를 주면 모든 상태의 여백 맨 앞(왼쪽)에 `원문 그대로 넣기`가 가리킬 때 선다. 쉴 때의 표시(✓ · ⊘ · `바뀜`)는
 * 그대로 오른쪽 끝에 붙고, 단추가 셋이어도 76px 자리를 넘치지 않는다. 잇는 중에는 `연결 취소`만 남는다.
 */
export const CopyEveryState: Story = {
	name: "원문 그대로 넣기 · 모든 상태",
	args: { onCopy: fn() },
	render: (args) => (
		<>
			<Block state="unseen" onLink={fn()} onExclude={fn()} onCopy={args.onCopy} />
			<Block state="seen" onReset={fn()} onCopy={args.onCopy} />
			<Block state="seen" excluded onReset={fn()} onCopy={args.onCopy} />
			<Block state="outdated" onConfirm={fn()} onCopy={args.onCopy} diff={CHANGED} />
			<Block state="unseen" linking onLink={fn()} onExclude={fn()} onCopy={args.onCopy} />
		</>
	),
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const all = margins(canvasElement);
		const copies = canvas.getAllByRole("button", { name: "원문 그대로 넣기" });
		// 잇는 중인 블록에는 서지 않는다.
		await expect(copies).toHaveLength(4);
		await expect(all[4]?.querySelector('button[aria-label="원문 그대로 넣기"]') ?? null).toBeNull();
		for (const [index, copy] of copies.entries()) {
			// 맨 앞(왼쪽)에 서고 쉴 때는 숨는다.
			await expect(all[index]?.firstElementChild).toBe(copy);
			await expect(getComputedStyle(copy).opacity).toBe("0");
			await userEvent.click(copy);
			await expect(args.onCopy).toHaveBeenCalledTimes(index + 1);
		}
		for (const margin of all) {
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

/**
 * 짝인 원문 글은 여백 밖에 있어, 부르는 쪽이 글을 가리킬 때 `revealed`를 켠다. 그러면 가리킬 때와 똑같이 숨은 단추가 드러나고
 * 쉴 때의 표시(✓)는 같은 자리에서 `연결 끊기`로 바뀐다. 글에서 벗어나면 다시 숨는다.
 */
export const Revealed: Story = {
	name: "글을 가리키면 드러남",
	render: () => (
		<>
			<Block state="unseen" onLink={fn()} onExclude={fn()} onCopy={fn()} />
			<Block state="seen" onReset={fn()} />
		</>
	),
	play: async ({ canvas, userEvent }) => {
		const [unseen, seen] = canvas.getAllByTestId("block") as [HTMLElement, HTMLElement];
		const opacities = (block: HTMLElement) =>
			within(block)
				.getAllByRole("button")
				.map((button) => getComputedStyle(button).opacity);
		const rest = seen.querySelector('[aria-hidden="true"]') as HTMLElement;
		await expect(opacities(unseen)).toEqual(["0", "0", "0"]);
		await expect(opacities(seen)).toEqual(["0"]);
		await expect(getComputedStyle(rest).opacity).toBe("1");
		await userEvent.hover(unseen.querySelector("p") as HTMLElement);
		await waitFor(() => expect(opacities(unseen)).toEqual(["1", "1", "1"]));
		await userEvent.hover(seen.querySelector("p") as HTMLElement);
		await waitFor(() => expect(opacities(seen)).toEqual(["1"]));
		await waitFor(() => expect(getComputedStyle(rest).opacity).toBe("0"));
		await waitFor(() => expect(opacities(unseen)).toEqual(["0", "0", "0"]));
	},
};
