import type { Block, BlockDefinition, Doc, MarkDefinition } from "@monti-cms/core";
import { KEPT, type KEPT_HTML } from "../constants.ts";

// 시험에서 문서를 만들고 견주는 도구. 브라우저 시험도 쓰므로 `@monti-cms/core`는 타입만 가져온다.

export const MEDIA_ID = "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
export const FILE_ID = "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";

export const blocks: BlockDefinition[] = [
	{ type: "callout", holds: "blocks" },
	{ type: "code-group", holds: "blocks" },
	{ type: "tabs", holds: "blocks", children: ["tab"] },
	{ type: "tab", holds: "blocks" },
	{ type: "embed", holds: "nothing" },
];

export const marks: MarkDefinition[] = [{ type: "color" }, { type: "tooltip" }];

let count = 0;

/** `id`가 붙은 블록. */
export function block(type: string, rest: Partial<Block> = {}): Block {
	count += 1;
	return { id: `t${count}`, type, ...rest };
}

export const text = (value: string, ...own: { type: string }[]) => ({
	type: "text" as const,
	text: value,
	...(own.length > 0 ? { marks: own } : {}),
});

export const paragraph = (value: string, ...own: { type: string }[]): Block =>
	block("paragraph", { content: [text(value, ...own)] });

export const code = (value: string, language: string): Block =>
	block("codeBlock", { attrs: { language }, content: [text(value)] });

export const kept = (raw: string, language: typeof KEPT | typeof KEPT_HTML = KEPT, id?: string): Block =>
	block("codeBlock", { ...(id ? { id } : {}), attrs: { language, kept: true }, content: [text(raw)] });

/** 문서 순서대로 늘어놓은 모든 블록. */
export function allBlocks(doc: Doc | null | undefined): Block[] {
	const visit = (item: Block): Block[] => [item, ...(item.children ?? []).flatMap(visit)];
	return (doc?.blocks ?? []).flatMap(visit);
}

/** `id`를 뺀 블록들. 각주의 `id`는 참조와 잇는 뜻이 있어 남긴다. */
export function meaningOf(items: readonly Block[] = []): object[] {
	return items.map(({ id, children, ...rest }) => ({
		...rest,
		...(rest.type === "footnote" ? { id } : {}),
		...(children ? { children: meaningOf(children) } : {}),
	}));
}

/** `type` 블록을 `depth`겹으로 감싼 문서. */
export function nested(depth: number, type = "quote"): Doc {
	let inner = paragraph("끝");
	for (let index = 1; index < depth; index += 1) inner = block(type, { children: [inner] });
	return { blocks: [inner] };
}

/** `depth`겹 객체. */
export function deepObject(depth: number): Record<string, unknown> {
	let value: Record<string, unknown> = {};
	for (let index = 1; index < depth; index += 1) value = { a: value };
	return value;
}
