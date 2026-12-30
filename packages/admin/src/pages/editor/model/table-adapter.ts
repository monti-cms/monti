import type { Block } from "../../../data/types.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "./inline-adapter.ts";
import { type MarkRegistry, NO_CUSTOM_MARKS } from "./mark-registry.ts";
import { extraAttrsOf, mergeExtraAttrs, type TiptapNode } from "./tiptap-json.ts";

const TABLE_ATTRS = ["header", "colWidths", "rows"] as const;

/** 저장된 인라인 노드 모양인지. */
export function isInline(value: unknown): value is InlineNode {
	if (!value || typeof value !== "object") return false;
	const node = value as Record<string, unknown>;
	if (node.type === "text") return typeof node.text === "string";
	if (node.type === "footnoteRef") return typeof node.id === "string";
	return node.type === "hardBreak";
}

/** 편집할 수 있는 표인지: 행과 열이 하나 이상이고, 모든 행의 열 수가 같고, 셀이 모두 인라인 배열이다. */
function editableRows(rows: unknown): InlineNode[][][] | null {
	if (!Array.isArray(rows) || rows.length === 0) return null;
	const width = Array.isArray(rows[0]) ? rows[0].length : 0;
	const regular = rows.every(
		(row) =>
			Array.isArray(row) &&
			row.length === width &&
			row.every((cell: unknown) => Array.isArray(cell) && cell.every(isInline)),
	);
	return width > 0 && regular ? (rows as InlineNode[][][]) : null;
}

/** Monti 표를 TipTap 표 노드로 바꾼다. 비정상 표는 `null`이라 부르는 쪽이 원형 그대로 보존한다. */
export function tableToTiptap(block: Block, marks: MarkRegistry = NO_CUSTOM_MARKS): TiptapNode | null {
	const rows = editableRows(block.attrs?.rows);
	if (!rows) return null;
	const extraAttrs = extraAttrsOf(block.attrs, TABLE_ATTRS);
	const { header = null, colWidths = null } = block.attrs ?? {};
	return {
		type: "table",
		attrs: { blockId: block.id, header, colWidths, ...(extraAttrs ? { extraAttrs } : {}) },
		content: rows.map((row) => ({
			type: "tableRow",
			content: row.map((cell) => {
				const content = inlinesToTiptap(cell, marks);
				return content ? { type: "tableCell", content } : { type: "tableCell" };
			}),
		})),
	};
}

/** TipTap 표 노드를 Monti 표로 바꾼다. 저장된 적 없는 `header` · `colWidths`는 적지 않는다. */
export function tableNodeToBlock(node: TiptapNode, id: string): Block {
	const rows = (node.content ?? []).map((row) => (row.content ?? []).map((cell) => tiptapToInlines(cell.content)));
	const { header, colWidths } = node.attrs ?? {};
	const known = {
		...(header === null || header === undefined ? {} : { header }),
		...(colWidths === null || colWidths === undefined ? {} : { colWidths }),
		rows,
	};
	return { id, type: "table", attrs: mergeExtraAttrs(known, node.attrs?.extraAttrs) };
}
