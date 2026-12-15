import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode, ResolvedPos, Schema } from "@tiptap/pm/model";
import { type EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { addColumn, addRow, removeColumn, removeRow, TableMap } from "@tiptap/pm/tables";
import { insertShare, removeShare } from "../../model/table-columns.ts";
import { insertBlock } from "./block-edits.ts";

/** 표 하나. `pos`는 표 바로 앞이다. */
export interface TableSpot {
	pos: number;
	node: ProseMirrorNode;
}

export interface CellSpot {
	row: number;
	column: number;
}

/** 표의 열 수. 한 칸이 여러 칸을 차지하는 일은 없다. */
export const columnCount = (table: ProseMirrorNode): number => table.firstChild?.childCount ?? 0;

function cellAround($at: ResolvedPos): (TableSpot & CellSpot) | null {
	for (let depth = $at.depth; depth > 0; depth--) {
		const node = $at.node(depth);
		if (node.type.name !== "table") continue;
		return { pos: $at.before(depth), node, row: $at.index(depth), column: $at.index(depth + 1) };
	}
	return null;
}

/** 커서가 있는 칸과 그 표. */
export const caretCell = (state: EditorState) => cellAround(state.selection.$head);

/** 한 칸의 글이 시작되는 자리. */
function cellStart({ pos, node }: TableSpot, { row, column }: CellSpot): number {
	let at = pos + 1;
	for (let index = 0; index < row; index++) at += node.child(index).nodeSize;
	at += 1;
	for (let index = 0; index < column; index++) at += node.child(row).child(index).nodeSize;
	return at + 1;
}

function caretInCell(tr: Transaction, table: TableSpot, { row, column }: CellSpot): void {
	const near = { row: Math.min(row, table.node.childCount - 1), column: Math.min(column, columnCount(table.node) - 1) };
	tr.setSelection(TextSelection.create(tr.doc, cellStart(table, near)));
}

export interface TableEdit {
	kind: "addRow" | "removeRow" | "addColumn" | "removeColumn";
	at: number;
}

/** 행이나 열을 더하거나 뺀다. 조절한 열 폭이 있으면 합이 100이 되게 함께 고친다. */
export function editTable(tr: Transaction, { pos, node }: TableSpot, { kind, at }: TableEdit): void {
	const rect = { map: TableMap.get(node), table: node, tableStart: pos + 1, left: 0, top: 0, right: 0, bottom: 0 };
	const columns = columnCount(node);
	const caret = cellAround(tr.selection.$head);
	closeHistory(tr);
	if (kind === "addRow") addRow(tr, rect, at);
	if (kind === "removeRow") removeRow(tr, rect, at);
	if (kind === "addColumn") addColumn(tr, rect, at);
	if (kind === "removeColumn") removeColumn(tr, rect, at);
	if (node.attrs.colWidths !== null && kind.endsWith("Column")) {
		const share = kind === "addColumn" ? insertShare : removeShare;
		tr.setNodeAttribute(pos, "colWidths", share(node.attrs.colWidths, columns, at));
	}
	// 커서가 있던 행이나 열을 지우면 그 자리에 온 칸으로 간다.
	const edited = tr.doc.nodeAt(pos);
	if (kind.startsWith("remove") && caret?.pos === pos && edited) caretInCell(tr, { pos, node: edited }, caret);
}

/** 2행 2열 표. 첫 행은 머리글이다. */
function newTable(schema: Schema): ProseMirrorNode | null {
	const { table, tableRow, tableCell } = schema.nodes;
	if (!table || !tableRow || !tableCell) return null;
	const row = () => tableRow.create(null, [tableCell.create(), tableCell.create()]);
	return table.create({ header: true }, [row(), row()]);
}

/** 커서 자리에 새 표를 넣고 첫 칸에 커서를 둔다. */
export function insertTable(tr: Transaction): void {
	const table = newTable(tr.doc.type.schema);
	if (!table) return;
	insertBlock(tr, table);
	const below = tr.selection.$from.before();
	caretInCell(tr, { pos: below - table.nodeSize, node: table }, { row: 0, column: 0 });
}
