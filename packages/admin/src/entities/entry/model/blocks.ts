import type { Block } from "../../../data/types.ts";

// 본문 블록 트리를 다루는 순수 함수. `bulletList` · `orderedList` · `quote`는 자식 블록(`children`)을 가진다.

/** 블록의 글자만 이어 붙인다(마크 · 각주 표시는 버린다). */
export function blockText(block: Block): string {
	return (block.content ?? []).map((inline) => (inline.type === "text" ? inline.text : "")).join("");
}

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
