import type { Meta, StoryObj } from "@storybook/react-vite";
import { type CSSProperties, type ReactNode, useState } from "react";
import { expect, fn } from "storybook/test";
import { CodeBlockActions, CodeBlockCopyButton, CodeBlockLanguage, CodeBlockTitle } from "./code-block.tsx";
import {
	CodeAside,
	CodeEditorArea,
	CodeEditorFrame,
	CodeGround,
	type CodeLineTone,
	CodeNumber,
	type CodeNumberProps,
} from "./code-editor.tsx";

interface DemoLine extends Pick<CodeNumberProps, "mark" | "edge" | "picked" | "linked"> {
	text: ReactNode;
	tone?: CodeLineTone;
	/** 이 줄에서 시작하는 접기의 마지막 줄 번호. */
	foldTo?: number;
	/** 처음에 닫혀 있는 접기. */
	closed?: boolean;
}

interface DemoProps {
	lines: readonly DemoLine[];
	title?: string;
	numbersOff?: boolean;
	readOnly?: boolean;
	picking?: boolean;
	/** 주면 줄을 고르는 중이고, 고른 줄의 번호로 부른다. */
	onPick?: (number: number) => void;
}

/** 하이라이터가 붙이는 두 테마의 색. */
const themed = (light: string, dark: string) => ({ "--shiki-light": light, "--shiki-dark": dark }) as CSSProperties;
const Keyword = ({ children }: { children: ReactNode }) => (
	<span data-token="" style={themed("#D73A49", "#F97583")}>
		{children}
	</span>
);

/** 접기를 여닫을 수 있는 코드 블록. 부품은 상태가 없어 쓰는 쪽이 이렇게 잇는다. */
function Demo({ lines, title, numbersOff, readOnly, picking, onPick }: DemoProps) {
	const [closed, setClosed] = useState(() => new Set(lines.flatMap((line, at) => (line.closed ? [at] : []))));
	const toggle = (at: number) =>
		setClosed((was) => new Set(was.has(at) ? [...was].filter((each) => each !== at) : [...was, at]));
	const hidden = (at: number) => [...closed].some((start) => at > start && at < (lines[start]?.foldTo ?? 0));
	const rows = lines.map((line, at) => ({ ...line, at }));
	const shown = rows.filter(({ at }) => !hidden(at));
	return (
		<CodeEditorFrame
			head={
				<>
					<CodeBlockLanguage readOnly value="TypeScript" />
					{title ? <CodeBlockTitle>{title}</CodeBlockTitle> : null}
					{readOnly ? (
						<CodeBlockActions>
							<CodeBlockCopyButton value="" />
						</CodeBlockActions>
					) : null}
				</>
			}
		>
			<CodeEditorArea
				picking={picking}
				gutter={shown.map(({ at, tone, mark, edge, picked, linked, foldTo }) => (
					<CodeNumber
						key={at}
						number={at + 1}
						{...{ tone, mark, edge, picked, linked, numbersOff, readOnly }}
						pickable={onPick !== undefined}
						onClick={() => onPick?.(at + 1)}
						folds={lines.some((line) => line.foldTo)}
						fold={
							foldTo ? { open: !closed.has(at), label: `${at + 1}번째 줄 접기`, onToggle: () => toggle(at) } : undefined
						}
					/>
				))}
				grounds={shown.map(({ at, tone, picked }) => <CodeGround key={at} tone={picked ? "picked" : tone} />)}
				aside={shown.map(({ at, foldTo = 0 }, row) =>
					closed.has(at) ? (
						<CodeAside key={at} row={row} onOpen={() => toggle(at)}>
							{`접힌 ${foldTo - at - 1}줄`}
						</CodeAside>
					) : null,
				)}
			>
				<code>
					{rows.map(({ text, at }) => (
						<span key={at} data-code-hidden={hidden(at) ? "" : undefined}>
							{text}
							{at < lines.length - 1 ? "\n" : null}
						</span>
					))}
				</code>
			</CodeEditorArea>
		</CodeEditorFrame>
	);
}

const LONG = `const message = "${"긴 줄은 접지 않고 옆으로 민다. ".repeat(12)}";`;
const FOLDED: DemoLine[] = [
	{
		text: (
			<>
				<Keyword>import</Keyword> {'{ run } from "./run";'}
			</>
		),
	},
	{ text: "" },
	{ text: "function start() {", foldTo: 6 },
	{ text: `\t${LONG}`, edge: "mid" },
	{ text: "\trun(message);", edge: "mid" },
	{ text: "}", edge: "end" },
	{
		text: (
			<>
				<Keyword>export</Keyword> {"{ start };"}
			</>
		),
	},
];

const meta = {
	title: "Editor/CodeEditor",
	component: CodeEditorFrame,
	subcomponents: { CodeEditorArea, CodeNumber, CodeGround, CodeAside },
	parameters: { layout: "padded" },
	args: { head: null },
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="max-w-2xl bg-block p-6">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof CodeEditorFrame>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 보이는 글줄의 위쪽 자리와 높이. 글자가 든 줄만 잰다. */
function textRows(root: HTMLElement): number[] {
	const walker = document.createTreeWalker(root.querySelector("pre") as HTMLElement, NodeFilter.SHOW_TEXT);
	const tops = new Set<number>();
	const range = document.createRange();
	while (walker.nextNode()) {
		range.selectNodeContents(walker.currentNode);
		for (const { top, height, width } of range.getClientRects()) if (width > 0) tops.add(Math.round(top + height / 2));
	}
	return [...tops].sort((a, b) => a - b);
}

const middles = (root: HTMLElement, slot: string) =>
	[...root.querySelectorAll(`[data-slot="${slot}"]`)].map((each) => {
		const { top, height } = each.getBoundingClientRect();
		return Math.round(top + height / 2);
	});

/** 줄 번호 · 바탕 · 글줄이 같은 24px 줄에 선다. */
async function expectAligned(root: HTMLElement) {
	const numbers = middles(root, "code-number");
	await expect(middles(root, "code-ground")).toEqual(numbers);
	await expect(numbers.slice(1).map((at, index) => at - (numbers[index] ?? 0))).toEqual(numbers.slice(1).map(() => 24));
	for (const at of textRows(root)) await expect(numbers.some((each) => Math.abs(each - at) <= 1)).toBe(true);
}

const foldPlay: Story["play"] = async ({ canvas, canvasElement, userEvent }) => {
	await expectAligned(canvasElement);
	await expect(
		[...canvasElement.querySelectorAll("[data-edge]")].map((each) => each.getAttribute("data-edge")),
	).toEqual(["mid", "mid", "end"]);
	await userEvent.click(canvas.getByRole("button", { name: "3번째 줄 접기" }));
	await expect(middles(canvasElement, "code-number")).toHaveLength(4);
	await expectAligned(canvasElement);
	const aside = canvas.getByRole("button", { name: "접힌 3줄" }).getBoundingClientRect();
	await expect(Math.round(aside.top + aside.height / 2)).toBe(middles(canvasElement, "code-number")[2]);
	await userEvent.click(canvas.getByRole("button", { name: "접힌 3줄" }));
	await expect(middles(canvasElement, "code-number")).toHaveLength(7);
};

const folds: Story = { render: () => <Demo title="src/start.ts" lines={FOLDED} />, play: foldPlay };
export const FoldsLight: Story = { ...folds, name: "접기 · 긴 줄 · 밝게", globals: { theme: "light" } };
export const FoldsDark: Story = { ...folds, name: "접기 · 긴 줄 · 어둡게", globals: { theme: "dark" } };

export const ClosedFold: Story = {
	name: "닫힌 접기",
	render: () => <Demo lines={FOLDED.map((line, at) => (at === 2 ? { ...line, closed: true } : line))} />,
};

/** 화면에 그려진 색의 상대 밝기. 반투명한 색은 쓰지 않는다. */
function luminance(color: string): number {
	const canvas = document
		.createElement("canvas")
		.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
	canvas.fillStyle = color;
	canvas.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
		const part = value / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
	const [high = 0, low = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);
	return (high + 0.05) / (low + 0.05);
}

const TONES: DemoLine[] = [
	{ text: "강조", tone: "neutral" },
	{ text: "초점", tone: "focus" },
	{ text: <span data-token="">나머지 줄</span>, tone: "dim" },
	{ text: "더한 줄", tone: "plus", mark: "+" },
	{ text: "뺀 줄", tone: "minus", mark: "−" },
	{ text: <span data-code-wavy="warning">경고</span>, tone: "warning" },
	{ text: <span data-code-wavy="error">오류</span>, tone: "error" },
	{ text: "고른 줄", picked: true },
	{ text: "효과가 있는 고른 줄", tone: "plus", mark: "+", picked: true },
	{ text: "보통 줄" },
];

const tonePlay: Story["play"] = async ({ canvasElement }) => {
	await expectAligned(canvasElement);
	const block = getComputedStyle(canvasElement.querySelector('[data-slot="code-editor-frame"]') as HTMLElement);
	const dim = canvasElement.querySelector('[data-token=""]') as HTMLElement;
	for (const row of canvasElement.querySelectorAll<HTMLElement>('[data-slot="code-number"]')) {
		const own = getComputedStyle(row);
		const ground = own.backgroundColor === "rgba(0, 0, 0, 0)" ? block.backgroundColor : own.backgroundColor;
		// 줄 번호와 본문 글자는 모든 바탕에서 4.5:1 이상으로 읽힌다.
		await expect(contrast(own.color, ground)).toBeGreaterThanOrEqual(4.5);
		await expect(contrast(block.color, ground)).toBeGreaterThanOrEqual(4.5);
	}
	await expect(contrast(getComputedStyle(dim).color, block.backgroundColor)).toBeGreaterThanOrEqual(4.5);
	await expect(getComputedStyle(dim).color).not.toBe(block.color);
};

const tones: Story = { render: () => <Demo lines={TONES} />, play: tonePlay };
export const TonesLight: Story = { ...tones, name: "줄의 결 · 밝게", globals: { theme: "light" } };
export const TonesDark: Story = { ...tones, name: "줄의 결 · 어둡게", globals: { theme: "dark" } };

export const NumbersOff: Story = {
	name: "줄 번호 끔",
	render: () => <Demo numbersOff lines={[{ text: "const a = 1;" }, { text: "const b = 2;", picked: true }]} />,
	play: async ({ canvasElement }) => {
		const [first] = canvasElement.querySelectorAll<HTMLElement>('[data-slot="code-number"]');
		await expect(
			getComputedStyle(first?.querySelector('[data-slot="code-number-digits"]') as HTMLElement).visibility,
		).toBe("hidden");
		// 번호를 꺼도 줄을 고를 자리는 남는다.
		await expect(first?.getBoundingClientRect().width).toBeGreaterThanOrEqual(24);
		await expect(getComputedStyle(first as HTMLElement).cursor).toBe("pointer");
	},
};

export const Picking: Story = {
	name: "줄 고르는 중",
	render: () => (
		<Demo picking lines={["하나", "둘", "셋", "넷"].map((text, at) => ({ text, picked: at === 1 || at === 2 }))} />
	),
	play: async ({ canvasElement }) => {
		const [one, two] = [...canvasElement.querySelectorAll('[data-slot="code-ground"][data-tone="picked"]')].map(
			(each) => each.getBoundingClientRect(),
		);
		// 이웃한 고른 줄 사이에 틈이 없다.
		await expect(two?.top).toBe(one?.bottom);
	},
};

const LINKED: DemoLine[] = [
	{ text: "const a = 1;", linked: true },
	{ text: "const b = 2;", tone: "plus", mark: "+", linked: true },
	{ text: "const c = 3;" },
];

export const Linked: Story = {
	name: "글과 이어진 줄",
	render: () => <Demo lines={LINKED} />,
	play: async ({ canvas, canvasElement }) => {
		await expectAligned(canvasElement);
		await expect(canvasElement.querySelectorAll('[data-slot="code-number-link"]')).toHaveLength(2);
		// 고르는 중이 아니면 번호는 Tab으로 닿지 않는다.
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

const onPick = fn();
const pickable: Story = {
	render: () => <Demo picking numbersOff lines={LINKED} onPick={onPick} />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		onPick.mockClear();
		await expectAligned(canvasElement);
		await userEvent.tab();
		const [first, second] = canvas.getAllByRole("button");
		await expect(first).toHaveFocus();
		await expect(first).toHaveAccessibleName("1번째 줄");
		await expect(first).toBeVisible();
		await userEvent.keyboard("{Enter}");
		await userEvent.tab();
		await expect(second).toHaveFocus();
		await userEvent.keyboard(" ");
		await expect(onPick.mock.calls).toEqual([[1], [2]]);
	},
};
export const PickableLight: Story = { ...pickable, name: "이을 줄 고르기 · 밝게", globals: { theme: "light" } };
export const PickableDark: Story = { ...pickable, name: "이을 줄 고르기 · 어둡게", globals: { theme: "dark" } };

export const Marks: Story = {
	name: "글자 효과",
	render: () => (
		<Demo
			lines={[
				{
					text: (
						<>
							<span data-effect="bold">굵게</span> <span data-effect="italic">italic</span>
						</>
					),
				},
				{
					text: (
						<>
							<span data-effect="strike">취소선</span> <span data-effect="underline">밑줄</span>
						</>
					),
				},
				{
					text: (
						<>
							<span data-monti-mark="codeTip">툴팁</span> <span data-effect="codeTip">규칙의 툴팁</span>
						</>
					),
				},
				{
					text: (
						<>
							<span data-monti-mark="codeFold">글자 접기</span> <span data-effect="codeFold">규칙의 접기</span>
						</>
					),
				},
			]}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		await expectAligned(canvasElement);
		await expect(getComputedStyle(canvas.getByText("툴팁")).textDecorationStyle).toBe("dotted");
		await expect(getComputedStyle(canvas.getByText("글자 접기")).outlineStyle).toBe("dashed");
	},
};

export const ReadOnly: Story = {
	name: "읽기 전용",
	render: () => <Demo readOnly title="src/start.ts" lines={FOLDED} />,
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByRole("button", { name: "복사" })).toBeVisible();
		const number = canvasElement.querySelector('[data-slot="code-number"]') as HTMLElement;
		await expect(getComputedStyle(number).cursor).toBe("default");
	},
};
