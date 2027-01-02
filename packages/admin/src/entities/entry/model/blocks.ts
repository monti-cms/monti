import type { Block } from "../../../data/types.ts";

// 본문 블록 트리를 다루는 순수 함수. `bulletList` · `orderedList` · `quote`는 자식 블록(`children`)을 가진다.

/** 인라인의 맨 글. 용도에 맞게 줄바꿈과 글 아닌 조각을 어떻게 읽을지 정한다. */
export function plainText(content: unknown, hardBreak = "\n", other = ""): string {
	if (!Array.isArray(content)) return "";
	return content
		.map((inline: unknown) => {
			if (typeof inline !== "object" || inline === null || !("type" in inline)) return other;
			if (inline.type === "text") return "text" in inline && typeof inline.text === "string" ? inline.text : "";
			return inline.type === "hardBreak" ? hardBreak : other;
		})
		.join("");
}

/** 표의 줄들. 모양이 어긋난 줄이나 칸은 빈 칸으로 본다. */
export const rowsOf = (block: Block): unknown[][] =>
	Array.isArray(block.attrs?.rows) ? block.attrs.rows.map((row: unknown) => (Array.isArray(row) ? row : [])) : [];

/** 번역에 쓰는 칸의 맨 글. */
export const cellText = (cell: unknown): string => plainText(cell);

/** 표 한 줄에서 빈 칸·구분자 자체가 글인 칸도 구별한다. */
function conflictCell(cell: unknown): string {
	const text = plainText(cell, "").trim();
	if (!text) return "—";
	return text === "—" || /[|"\r\n]/.test(text) ? JSON.stringify(text) : text;
}

/** 충돌 비교에서 블록이 직접 담은 글. 일반 글은 마크·각주 표시·줄바꿈을 버리고, 표는 행별로, 이미지는 설명을 읽는다. */
export function blockText(block: Block): string[] {
	const text = plainText(block.content, "").trim();
	const lines = text ? [text] : [];
	if (block.type === "table") {
		for (const row of rowsOf(block)) {
			if (row.length) lines.push(row.map(conflictCell).join(" | "));
		}
	}
	const caption = block.type === "image" && typeof block.attrs?.caption === "string" ? block.attrs.caption.trim() : "";
	if (caption) lines.push(caption);
	return lines;
}

/** 중첩 블록 트리에서 읽는 차례로 충돌 비교의 텍스트 줄을 모두 뽑는다. */
export function collectBlockTexts(blocks: readonly Block[]): string[] {
	const lines: string[] = [];
	for (const block of blocks) {
		lines.push(...blockText(block));
		if (block.children?.length) lines.push(...collectBlockTexts(block.children));
	}
	return lines;
}
