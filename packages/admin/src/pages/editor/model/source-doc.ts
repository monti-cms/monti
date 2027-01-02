import type { Block } from "../../../data/types.ts";
import { plainText, rowsOf } from "../../../entities/entry/model/blocks.ts";

// 원문 블록의 글을 비교할 수 있는 한 줄로 뽑는다(`바뀜` 비교, 원형 보존 블록의 글).

/** 비교할 블록의 글. 표는 칸마다, 줄바꿈은 빈칸 하나로 잇는다. */
export const comparableText = (block: Block): string =>
	[block.content ?? [], ...rowsOf(block).flat().filter(Array.isArray)]
		.map((inlines) => plainText(inlines, " ", " "))
		.join(" ")
		.trim();

/** 원형 보존 블록을 대신하는 글: 종류 이름과 원래 글(`[callout] 알림 글`). */
export function rawLabel(raw: Block | null): string {
	const detail = raw ? comparableText(raw) : "";
	return `[${raw?.type ?? "block"}]${detail ? ` ${detail}` : ""}`;
}
