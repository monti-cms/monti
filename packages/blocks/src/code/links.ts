import type { Block, Doc } from "@monti-cms/core";
import { resolveCodeBlock } from "./notation/resolve";
import { ownValue } from "./shape";
import type { CodeRefBlock, CodeRefOptions, CodeRefTarget, Inline, ResolvedCodeRef } from "./types";
import { ANCHOR } from "./values";

/** 글을 따라 들어가는 최대 깊이. 렌더러가 그리는 깊이와 같다. */
const MAX_DEPTH = 32;

/** 이름을 `id`에 쓸 수 있는 글자로만 적는다. 나머지는 UTF-16 단위마다 `~`와 네 자리 십육진수로 바꿔, 이름이 다르면 결과도 다르다. */
export const nameToken = (text: string) =>
	text.replace(/[^A-Za-z0-9_]/g, (unit) => `~${unit.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** 코드 블록에서 이름 붙인 줄의 `id`. 블록과 이름의 짝이 다르면 `id`도 다르다. */
export const codeLineId = (block: string, anchor: string): string => `code-${nameToken(block)}--${nameToken(anchor)}`;

/** `MAX_DEPTH`까지의 모든 블록. */
export function blocksWithin(blocks: readonly Block[], depth = 1): Block[] {
	if (depth > MAX_DEPTH) return [];
	return blocks.flatMap((block) => [block, ...blocksWithin(block.children ?? [], depth + 1)]);
}

/** 코드 블록에 이름 붙인 줄들. 이름이 같으면 먼저 나온 것이다. */
function anchorsOf(block: Block): CodeRefBlock["anchors"] {
	const anchors = new Map<string, { start: number; end: number }>();
	for (const { name, start, end, attrs } of resolveCodeBlock(block).lines)
		if (name === ANCHOR && attrs?.id && !anchors.has(attrs.id)) anchors.set(attrs.id, { start, end });
	return anchors;
}

/**
 * 연결이 부를 수 있는 `id`마다의 코드 블록. `blockLinks`의 원문 `id`는 문서에 그 블록이 없고 이어진 번역본 블록이 있을 때만 넣는다.
 */
export function codeBlocksByRef(doc: Doc, { blockLinks = {} }: CodeRefOptions = {}): Map<string, CodeRefBlock> {
	const byId = new Map<string, CodeRefBlock>();
	for (const block of blocksWithin(doc.blocks))
		if (block.type === "codeBlock" && !byId.has(block.id))
			byId.set(block.id, { id: block.id, anchors: anchorsOf(block) });
	const translated = Object.entries(blockLinks).flatMap(([source, target]) => {
		const block = byId.has(source) ? undefined : byId.get(target);
		return block ? [[source, block] as const] : [];
	});
	return new Map([...byId, ...translated]);
}

/** 연결이 닿는 블록과 줄. 끊긴 연결이면 `null`이다. */
export function resolveCodeRef(
	blocks: ReadonlyMap<string, CodeRefBlock>,
	{ block, anchor }: CodeRefTarget,
): ResolvedCodeRef | null {
	const found = blocks.get(block);
	const lines = found?.anchors.get(anchor);
	return found && lines ? { block: found.id, anchor, ...lines } : null;
}

/** 블록에서 이어진 글마다의 조각들. 표는 칸마다 따로다. */
export function inlineGroups({ type, attrs, content = [] }: Block): Inline[][] {
	const rows = type === "table" ? ownValue(attrs, "rows") : undefined;
	return Array.isArray(rows) ? rows.flat() : [content];
}

/** 코드 연결의 속성이 가리키는 곳. */
export const refTarget = ({ block, anchor }: Readonly<Record<string, unknown>>): CodeRefTarget => ({
	block: String(block ?? ""),
	anchor: String(anchor ?? ""),
});

const refsIn = (block: Block): CodeRefTarget[] =>
	inlineGroups(block)
		.flat()
		.flatMap((part) => (part.type === "text" ? (part.marks ?? []) : []))
		.filter(({ type }) => type === "codeRef")
		.map(refTarget);

/** 대상 블록이나 이름이 없는 코드 연결들. `block`은 연결이 적힌 블록의 `id`다. */
export function brokenCodeRefs(doc: Doc, options?: CodeRefOptions): { block: string; ref: CodeRefTarget }[] {
	const blocks = codeBlocksByRef(doc, options);
	return blocksWithin(doc.blocks).flatMap((block) =>
		refsIn(block)
			.filter((ref) => resolveCodeRef(blocks, ref) === null)
			.map((ref) => ({ block: block.id, ref })),
	);
}
