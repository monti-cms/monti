import { closeHistory } from "@tiptap/pm/history";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import type { EditorCodeBlockProps } from "../../../../shared/lib/editor-code-block.ts";
import { safeDecorations } from "../../model/code-decoration.ts";
import { codeMarkTypes, editorMarkName, fitsDefinition, type MarkRegistry } from "../../model/mark-registry.ts";
import { changeCodeAttrs, isPlainPatch } from "./code-child.ts";
import { paintCode } from "./code-decorations.ts";
import {
	type CodeSpot,
	codeSpotOf,
	rewriteCode,
	SKIP_CODE_TRACK,
	selectionIn,
	writeCodeAttrs,
} from "./code-rewrite.ts";
import { applyCustomMark, customMarkOn, customMarkResults, markSpan, type TextRange } from "./mark-edits.ts";

// 본문의 코드 블록 하나를 고치는 동작. 사이트의 `codeEditor`가 부르는 순간의 본문을 읽고 고친다.

/** 부르는 순간의 편집 화면. */
export interface CodeEditsHost {
	readOnly: boolean;
	marks: MarkRegistry;
	getPos: () => number | undefined;
}

type CodeActions = Pick<EditorCodeBlockProps, "setAttrs" | "setCodeMark" | "materialize" | "setDecorations">;

/** `range`의 글자에 빠짐없이 걸린 마크 `type`의 속성. 하나라도 걸리지 않았으면 `null`이다. */
function activeMark({ doc, schema }: EditorState, range: TextRange, type: string, marks: MarkRegistry) {
	if (marks.has(type)) {
		const { active, attrs } = customMarkOn(doc, [range], type);
		return active ? (attrs ?? {}) : null;
	}
	let isActive = true;
	doc.nodesBetween(range.from, range.to, (node) => {
		if (node.isText && !schema.marks[type]?.isInSet(node.marks)) isActive = false;
	});
	return isActive ? true : null;
}

/** 고른 글자에 걸린 마크들. 빈 선택이면 커서가 놓인 글자의 것이다. */
export function activeCodeMarks(
	state: EditorState,
	range: TextRange,
	marks: MarkRegistry,
): EditorCodeBlockProps["activeMarks"] {
	const found: Record<string, Readonly<Record<string, unknown>> | true> = {};
	for (const type of codeMarkTypes(marks)) {
		const isCursor = range.from === range.to;
		const at = isCursor ? markSpan(state.doc, range.from, editorMarkName(marks, type)) : range;
		const active = at && activeMark(state, at, type, marks);
		if (active) found[type] = active;
	}
	return found;
}

/** 마크 하나를 걸거나(`attrs`) 뺀다(`null`). 걸 수 없으면 `null`을 돌려준다. */
function markEdit(state: EditorState, spot: CodeSpot, type: unknown, attrs: unknown, marks: MarkRegistry) {
	const selected = selectionIn(state, spot);
	if (!selected || typeof type !== "string" || !codeMarkTypes(marks).includes(type)) return null;
	const mark = state.schema.marks[editorMarkName(marks, type)];
	const range = selected.from === selected.to ? markSpan(state.doc, selected.from, mark?.name ?? "") : selected;
	if (!mark || !range) return null;
	const { tr } = state;
	if (attrs === null) return closeHistory(tr).removeMark(range.from, range.to, mark);
	if (attrs !== undefined && !isPlainPatch(attrs)) return null;
	if (!marks.has(type))
		return Object.keys(attrs ?? {}).length > 0 ? null : closeHistory(tr).addMark(range.from, range.to, mark.create());
	const results = customMarkResults(state.doc, [range], type, attrs ?? {});
	if (results.length === 0 || !results.every((each) => fitsDefinition(marks, { ...each, type }))) return null;
	applyCustomMark(tr, [range], type, attrs ?? {});
	return tr;
}

/** 코드 블록의 장식을 통째로 바꾼다. `expected`와 달라진 코드의 것은 늦게 온 것이라 버린다. */
function paint(editor: Editor, pos: number | undefined, ...given: Parameters<CodeActions["setDecorations"]>): void {
	const [decorations, expected] = given;
	const spot = codeSpotOf(editor.state, pos);
	if (!spot) return;
	const code = spot.node.textContent;
	const isLate = expected && (expected.code !== code || expected.language !== (spot.node.attrs.language ?? null));
	if (isLate) return;
	const tr = paintCode(editor.state, { pos: spot.pos, decorations: safeDecorations(decorations, code.length) });
	if (tr) editor.view.dispatch(tr);
}

/** 코드 블록 하나의 동작들. 부르는 순간 그 자리에 코드 블록이 없으면 아무것도 하지 않는다. */
export function codeActions(editor: Editor, host: () => CodeEditsHost): CodeActions {
	/** 고칠 수 있을 때만 `edit`이 만든 트랜잭션을 보낸다. */
	const commit = (edit: (spot: CodeSpot, marks: MarkRegistry) => Transaction | null): boolean => {
		const { readOnly, marks, getPos } = host();
		if (readOnly || editor.isDestroyed) return false;
		const spot = codeSpotOf(editor.state, getPos());
		const tr = spot && edit(spot, marks);
		if (tr) editor.view.dispatch(tr);
		return Boolean(tr);
	};
	return {
		setAttrs: (patch) =>
			commit(({ pos, node }) => {
				const attrs = changeCodeAttrs(node.attrs, patch);
				if (!attrs) return null;
				const tr = closeHistory(editor.state.tr);
				writeCodeAttrs(tr, pos, attrs);
				return tr;
			}),
		setCodeMark: (type, attrs) => commit((spot, marks) => markEdit(editor.state, spot, type, attrs, marks)),
		materialize: (next) =>
			commit((spot, marks) => {
				const tr = closeHistory(editor.state.tr).setMeta(SKIP_CODE_TRACK, true);
				return rewriteCode(tr, spot, next, marks) ? tr : null;
			}),
		setDecorations: (...given) => {
			if (!editor.isDestroyed) paint(editor, host().getPos(), ...given);
		},
	};
}
