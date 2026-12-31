import type { Block, Doc, DocIssue } from "@monti-cms/core";

type Attrs = Record<string, unknown>;
type Content = NonNullable<Block["content"]>;
type Mark = { type: string; [attr: string]: unknown };

let count = 0;

/** `id`가 붙은 블록. */
export function block(type: string, attrs?: Attrs, rest: Partial<Block> = {}): Block {
	count += 1;
	return { id: `b${count}`, type, ...(attrs ? { attrs } : {}), ...rest };
}

export const text = (value: string, ...marks: Mark[]): Content[number] => ({
	type: "text",
	text: value,
	...(marks.length > 0 ? { marks } : {}),
});

export const paragraph = (...content: Content): Block => block("paragraph", undefined, { content });

/** `children`을 담은 블록. */
export const holding = (type: string, attrs: Attrs | undefined, ...children: Block[]): Block =>
	block(type, attrs, { children });

/** 코드 블록. `title`은 파일의 경로다. */
export const code = (value: string, title?: string): Block =>
	block("codeBlock", { language: "ts", ...(title === undefined ? {} : { title }) }, { content: [text(value)] });

/** `id`를 정한 TypeScript 코드 블록. */
export const codeAs = (id: string, attrs: Attrs, ...content: Content): Block => ({
	...block("codeBlock", { language: "ts", ...attrs }, { content }),
	id,
});

export const effect = (name: string, start: number, end: number, attrs?: Attrs) => ({
	name,
	start,
	end,
	...(attrs ? { attrs } : {}),
});

/** 최상위 블록 가운데 `from`번째부터 `size`개 안에서 찾은 문제의 경로. */
export function pathsWithin(issues: readonly DocIssue[], from: number, size: number): string[] {
	return issues
		.map(({ path }) => path)
		.filter((path) => {
			const index = Number(/^blocks\[(\d+)\]/.exec(path)?.[1]);
			return index >= from && index < from + size;
		});
}

/** 새로 발급되는 블록 `id`를 뺀 블록들. */
export function withoutIds(blocks: Doc["blocks"]): object[] {
	return blocks.map(({ id: _id, children, ...rest }) => ({
		...rest,
		...(children ? { children: withoutIds(children) } : {}),
	}));
}
