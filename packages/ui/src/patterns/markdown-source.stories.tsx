import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { MarkdownSource, MarkdownSourcePart as Part } from "./markdown-source.tsx";

/** 원문 전체. 화면에 보이는 글자가 이것과 똑같아야 한다. */
const SOURCE = `# 제목

## 둘째 단계

### 셋째 단계

#### 넷째 단계

본문에 **굵게** *기울임* ~~취소선~~ [라벨](https://monti.dev) \`코드\`

> 인용한 **글**

- 목록[^1]

\`\`\`ts
const a = 1;
\`\`\`

<Callout tone="info">
`;

const CONTENT = (
	<>
		<Part kind="heading1">
			<Part kind="mark">#</Part> 제목
		</Part>
		{"\n\n"}
		<Part kind="heading2">
			<Part kind="mark">##</Part> 둘째 단계
		</Part>
		{"\n\n"}
		<Part kind="heading3">
			<Part kind="mark">###</Part> 셋째 단계
		</Part>
		{"\n\n"}
		<Part kind="heading4">
			<Part kind="mark">####</Part> 넷째 단계
		</Part>
		{"\n\n본문에 "}
		<Part kind="mark">**</Part>
		<Part kind="strong">굵게</Part>
		<Part kind="mark">**</Part> <Part kind="mark">*</Part>
		<Part kind="emphasis">기울임</Part>
		<Part kind="mark">*</Part> <Part kind="mark">~~</Part>
		<Part kind="strike">취소선</Part>
		<Part kind="mark">~~</Part> <Part kind="mark">[</Part>
		<Part kind="link">라벨</Part>
		<Part kind="mark">](https://monti.dev)</Part>{" "}
		<Part kind="code">
			<Part kind="mark">`</Part>코드<Part kind="mark">`</Part>
		</Part>
		{"\n\n"}
		<Part kind="quote">
			<Part kind="mark">{"> "}</Part>인용한 <Part kind="mark">**</Part>
			<Part kind="strong">글</Part>
			<Part kind="mark">**</Part>
		</Part>
		{"\n\n"}
		<Part kind="mark">- </Part>목록<Part kind="mark">[^1]</Part>
		{"\n\n"}
		<Part kind="codeBlock">
			<Part kind="mark">```ts</Part>
			{"\nconst a = 1;\n"}
			<Part kind="mark">```</Part>
		</Part>
		{"\n\n"}
		<Part kind="tag">{'<Callout tone="info">'}</Part>
		{"\n"}
	</>
);

const meta = {
	title: "Components/Display/MarkdownSource",
	component: MarkdownSource,
	subcomponents: { MarkdownSourcePart: Part },
	args: { children: CONTENT },
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="max-w-2xl bg-block p-10">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof MarkdownSource>;
export default meta;

type Story = StoryObj<typeof meta>;

const play: Story["play"] = async ({ canvasElement }) => {
	const source = canvasElement.querySelector("pre") as HTMLElement;
	const style = (kind: string) => getComputedStyle(canvasElement.querySelector(`[data-kind="${kind}"]`) as HTMLElement);
	await expect(source.textContent).toBe(SOURCE);
	// 끌어 복사한 글도 원문 그대로다. 브라우저는 보이지 않는 맨 끝 줄바꿈 하나만 뺀다.
	getSelection()?.selectAllChildren(source);
	await expect(getSelection()?.toString()).toBe(SOURCE.trimEnd());
	getSelection()?.removeAllRanges();
	await expect(["heading1", "heading2", "heading3", "heading4"].map((kind) => style(kind).fontSize)).toEqual([
		"30px",
		"20px",
		"18px",
		"16px",
	]);
	await expect(["heading4", "strong"].map((kind) => style(kind).fontWeight)).toEqual(["700", "700"]);
	await expect(style("emphasis").fontStyle).toBe("italic");
	await expect(style("strike").textDecorationLine).toBe("line-through");
	await expect(style("link").textDecorationLine).toBe("underline");
	const mono = style("codeBlock").fontFamily;
	await expect(mono).not.toBe(getComputedStyle(source).fontFamily);
	await expect([style("code").fontFamily, style("tag").fontFamily]).toEqual([mono, mono]);
	// 고정폭 글자가 줄을 벌리지 않는다: 코드 블록 세 줄은 본문 줄 높이(28px)의 간격으로 선다.
	const tops = [...(canvasElement.querySelector('[data-kind="codeBlock"]') as HTMLElement).getClientRects()].map(
		({ top }) => top,
	);
	await expect(Math.max(...tops) - Math.min(...tops)).toBe(56);
	// 기호는 제목 안에서도 흐리다.
	await expect(style("mark").color).not.toBe(getComputedStyle(source).color);
	await expect(style("mark").fontSize).toBe("30px");
};

export const Light: Story = { name: "원문 · 밝게", globals: { theme: "light" }, play };

export const Dark: Story = { name: "원문 · 어둡게", globals: { theme: "dark" }, play };

/** 첫 글자가 앞 글과 같은 왼쪽 선에서 시작하고, 긴 줄은 칸 안에서 접힌다. */
export const LongLines: Story = {
	name: "긴 줄",
	args: {
		children: (
			<>
				<Part kind="mark">**</Part>
				<Part kind="strong">{"띄어쓰기없는긴줄".repeat(20)}</Part>
				<Part kind="mark">**</Part>
				{"\n"}
				<Part kind="codeBlock">{"a".repeat(300)}</Part>
			</>
		),
	},
	play: async ({ canvasElement }) => {
		const source = canvasElement.querySelector("pre") as HTMLElement;
		const text = document.createRange();
		text.selectNodeContents(source);
		const box = source.getBoundingClientRect();
		await expect(text.getBoundingClientRect().left).toBe(box.left);
		await expect(source.scrollWidth).toBe(source.clientWidth);
		// 스스로 초점을 받지 않아 글을 누르고 화살표를 눌러도 초점 테두리가 서지 않는다.
		await expect(source.tabIndex).toBe(-1);
	},
};
