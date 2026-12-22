import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import type { CellPosition } from "./use-cursor-block.ts";

// 읽기 전용 원문 칸의 블록에 확인 상태와 강조를 `data-source-*`로 붙인다. 모양은 `editor.css`가 맡는다.

/** 원문 블록 하나의 상태: 확인 상태, 번역 안 함, 커서가 있는 번역 블록과 이어짐(`active`), 잇는 중(`linking`). */
export interface SourceMark {
	state: "unseen" | "seen" | "outdated";
	excluded?: boolean;
	active?: boolean;
	/** 이어진 번역 표에서 커서가 있는 셀의 자리. 원문 표에 같은 자리가 있으면 표 대신 그 셀만 강조한다. */
	activeCell?: CellPosition;
	linking?: boolean;
}

type SourceMarks = ReadonlyMap<string, SourceMark>;

interface SourceMarkState {
	marks: SourceMarks;
	decorations: DecorationSet;
}

export const sourceMarksKey = new PluginKey<SourceMarkState>("montiSourceMarks");

function attrsOf(mark: SourceMark): Record<string, string> {
	const attrs: Record<string, string> = { "data-source-state": mark.state };
	if (mark.state === "seen" && mark.excluded) attrs["data-source-excluded"] = "";
	if (mark.active) attrs["data-source-active"] = "";
	if (mark.linking) attrs["data-source-linking"] = "";
	return attrs;
}

/** 표에서 `cell` 자리 셀의 시작과 끝. 원문 표가 더 작아 그 자리가 없으면 `null`이다. */
function findCell(table: ProseMirrorNode, tablePos: number, { row, col }: CellPosition) {
	const rowNode = table.maybeChild(row);
	const cellNode = rowNode?.maybeChild(col);
	if (!rowNode || !cellNode) return null;
	let pos = tablePos + 1;
	for (let index = 0; index < row; index++) pos += table.child(index).nodeSize;
	pos += 1;
	for (let index = 0; index < col; index++) pos += rowNode.child(index).nodeSize;
	return { pos, end: pos + cellNode.nodeSize };
}

function activeCellOf(node: ProseMirrorNode, pos: number, { active, linking, activeCell }: SourceMark) {
	if (node.type.name !== "table" || !active || linking || !activeCell) return null;
	return findCell(node, pos, activeCell);
}

function decorate(doc: ProseMirrorNode, marks: SourceMarks): DecorationSet {
	if (marks.size === 0) return DecorationSet.empty;
	const found: Decoration[] = [];
	doc.descendants((node, pos) => {
		const mark = marks.get(node.attrs.blockId);
		if (!mark) return;
		const cell = activeCellOf(node, pos, mark);
		found.push(Decoration.node(pos, pos + node.nodeSize, attrsOf(cell ? { ...mark, active: false } : mark)));
		if (cell) found.push(Decoration.node(cell.pos, cell.end, { "data-source-active-cell": "" }));
	});
	return DecorationSet.create(doc, found);
}

/** 원문 블록 상태 표시. 블록 `id`마다의 상태는 `sourceMarksKey`의 메타로 받는다. */
export const SourceDecorations = Extension.create({
	name: "montiSourceMarks",
	addProseMirrorPlugins() {
		return [
			new Plugin<SourceMarkState>({
				key: sourceMarksKey,
				state: {
					init: () => ({ marks: new Map(), decorations: DecorationSet.empty }),
					apply(tr, prev, _old, state) {
						const marks = tr.getMeta(sourceMarksKey) as SourceMarks | undefined;
						if (marks) return { marks, decorations: decorate(state.doc, marks) };
						return tr.docChanged ? { marks: prev.marks, decorations: decorate(state.doc, prev.marks) } : prev;
					},
				},
				props: { decorations: (state) => sourceMarksKey.getState(state)?.decorations },
			}),
		];
	},
});
