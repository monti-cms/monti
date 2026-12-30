import type { Block } from "../../../data/types.ts";

// 원문 블록의 글을 비교할 수 있는 한 줄로 뽑는다(`바뀜` 비교, 원형 보존 블록의 글).

type Inline = NonNullable<Block["content"]>[number];

/** 표의 칸들(`attrs.rows`). 모양이 정해져 있지 않다: 줄이나 칸의 모양이 어긋나면 없는 것으로 보고, 칸 안에 `null`이 있을 수 있다. */
const cellsOf = ({ attrs }: Block): (Inline | null)[][] =>
	Array.isArray(attrs?.rows) ? attrs.rows.flat().filter(Array.isArray) : [];

/** 비교할 블록의 글. 표는 칸마다, 줄바꿈은 빈칸 하나로 잇는다. */
export const comparableText = (block: Block): string =>
	[block.content ?? [], ...cellsOf(block)]
		.map((inlines) => inlines.map((inline) => (inline?.type === "text" ? inline.text : " ")).join(""))
		.join(" ")
		.trim();

/** 원형 보존 블록을 대신하는 글: 종류 이름과 원래 글(`[callout] 알림 글`). */
export function rawLabel(raw: Block | null): string {
	const detail = raw ? comparableText(raw) : "";
	return `[${raw?.type ?? "block"}]${detail ? ` ${detail}` : ""}`;
}
