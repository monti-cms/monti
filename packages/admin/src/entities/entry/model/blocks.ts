import type { Block } from "../../../data/types.ts";

// 본문 블록 트리를 다루는 순수 함수. `bulletList` · `orderedList` · `quote`는 자식 블록(`children`)을 가진다.

/** 중첩 블록 트리 안에서 id가 일치하는 블록을 찾는다. */
export function findBlockInTree(blocks: readonly Block[], blockId: string): Block | undefined {
	for (const block of blocks) {
		if (block.id === blockId) return block;
		if (block.children?.length) {
			const found = findBlockInTree(block.children, blockId);
			if (found) return found;
		}
	}
	return undefined;
}

/** 중첩 블록 트리에서 `blockId`가 속한 형제 배열을 찾아 `transform`으로 바꾼다(분할 · 병합 · 슬래시 교체에 쓴다). */
export function mutateBlockListInTree(
	blocks: readonly Block[],
	blockId: string,
	transform: (list: readonly Block[], index: number) => Block[],
): { blocks: Block[]; changed: boolean } {
	const direct = blocks.findIndex((item) => item.id === blockId);
	if (direct !== -1) return { blocks: transform(blocks, direct), changed: true };
	let changed = false;
	const next = blocks.map((block) => {
		if (!block.children?.length) return block;
		const sub = mutateBlockListInTree(block.children, blockId, transform);
		if (!sub.changed) return block;
		changed = true;
		return { ...block, children: sub.blocks };
	});
	return { blocks: changed ? next : [...blocks], changed };
}

/** 중첩 블록 트리 안에서 id가 일치하는 블록을 바꾼다. 바뀌지 않은 가지는 같은 객체로 둔다. */
export function updateBlockInTree(
	blocks: readonly Block[],
	blockId: string,
	updater: (block: Block) => Block,
): Block[] {
	return blocks.map((block) => {
		if (block.id === blockId) return updater(block);
		if (block.children && block.children.length > 0) {
			const nextChildren = updateBlockInTree(block.children, blockId, updater);
			if (nextChildren !== block.children) return { ...block, children: nextChildren };
		}
		return block;
	});
}

/** 블록의 글자만 이어 붙인다(마크 · 각주 표시는 버린다). */
export function blockText(block: Block): string {
	return (block.content ?? []).map((inline) => (inline.type === "text" ? inline.text : "")).join("");
}

/** 블록의 글자를 바꾼다: 문단 · 제목은 마크 없는 글자 하나가 된다. */
export const withText = (block: Block, text: string): Block => ({ ...block, content: [{ type: "text", text }] });

/** 중첩 블록 트리에서 비어 있지 않은 텍스트 줄을 모두 뽑는다(충돌 비교 등에 쓴다). */
export function collectBlockTexts(blocks: readonly Block[]): string[] {
	const lines: string[] = [];
	for (const block of blocks) {
		const text = blockText(block).trim();
		if (text) lines.push(text);
		if (block.children?.length) lines.push(...collectBlockTexts(block.children));
	}
	return lines;
}
