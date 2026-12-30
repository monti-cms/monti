import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useEffect } from "react";
import { isCustom } from "./block-edits.ts";
import { FLOATING } from "./use-dismiss.ts";

/** 표에서 셀의 자리. 행과 그 행 안의 셀을 0부터 센다. */
export interface CellPosition {
	row: number;
	col: number;
}

/** 커서가 놓인 번역 블록. 원문 블록을 이을 대상이다. */
export interface CursorBlock {
	id: string;
	/** 블록의 앞 글. 글이 없는 블록(그림 · 구분선)이면 빈 글자다. */
	preview: string;
	/** 표 안이면 커서가 있는 셀의 자리. */
	cell?: CellPosition;
}

const PREVIEW_LENGTH = 24;

const CONTAINERS = new Set(["blockquote", "bulletList", "orderedList", "taskList", "listItem", "taskItem"]);

/** 다른 블록을 품는 블록인지. */
const isContainer = (node: ProseMirrorNode) =>
	CONTAINERS.has(node.type.name) || (isCustom(node) && !node.isLeaf && !node.isTextblock);

/** 초점이 이리로 옮겨 가도 커서 블록을 잊지 않는 곳: 원문 칸과 그 머리, 번역 도구가 선 하단 상태 줄, 상단 막대의 원문 칸 열기 단추(`data-keep-cursor`), 본문이나 원문 칸이 띄운 것. */
const KEEPS_CURSOR = `[data-slot="source-split-source"], [data-slot="source-split-header"], [data-slot="status-bar"], [data-keep-cursor], ${FLOATING}`;

const PRESSES = ["pointerdown", "mousedown"] as const;
const RELEASES = ["pointerup", "pointercancel", "mouseup"] as const;

/** 커서가 있는 가장 안쪽 블록. 블록을 통째로 골랐고 그것이 다른 블록을 품으면 그 안의 첫 블록이다. */
function cursorNode({ selection }: EditorState): ProseMirrorNode | null {
	if (selection instanceof NodeSelection) {
		let node: ProseMirrorNode | null = selection.node;
		while (node && isContainer(node)) node = node.firstChild;
		if (node?.attrs.blockId) return node;
	}
	const { $from } = selection;
	for (let depth = $from.depth; depth > 0; depth--) {
		const node = $from.node(depth);
		if (node.attrs.blockId) return isContainer(node) ? null : node;
	}
	return null;
}

function cursorCell({ selection: { $from } }: EditorState): CellPosition | undefined {
	for (let depth = $from.depth - 1; depth > 0; depth--) {
		if ($from.node(depth).type.name === "table") return { row: $from.index(depth), col: $from.index(depth + 1) };
	}
	return undefined;
}

function cursorBlock(state: EditorState): CursorBlock | null {
	const node = cursorNode(state);
	if (node === null) return null;
	const text = node.textContent.trim();
	const preview = text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH).trimEnd()}…` : text;
	return { id: String(node.attrs.blockId), preview, cell: cursorCell(state) };
}

/**
 * 커서가 있는 블록이나 표의 셀이 바뀔 때마다 알린다. 본문에 초점이 없으면 `null`이지만, 원문 칸에서 `연결`을 누르러 간 동안에는 그대로 둔다.
 */
export function useCursorBlock(
	editor: Editor | null,
	onChange: ((next: CursorBlock | null) => void) | undefined,
): void {
	useEffect(() => {
		if (!editor || !onChange) return;
		let within = editor.isFocused;
		let last = "";
		const report = () => {
			const next = within ? cursorBlock(editor.state) : null;
			const key = next ? `${next.id} ${next.cell?.row}:${next.cell?.col} ${next.preview}` : "";
			if (key === last) return;
			last = key;
			onChange(next);
		};
		const moveTo = (target: EventTarget | null) => {
			const inBody = target instanceof Node && editor.view.dom.contains(target);
			if (!inBody && target instanceof Element && target.closest(KEEPS_CURSOR)) return;
			within = inBody;
			report();
		};
		// 초점을 받지 않는 곳을 누르면 `relatedTarget`이 없어, 누른 자리로 어디로 갔는지 안다. 창을 바꾼 것은 떠난 것이 아니다.
		let pressed: EventTarget | null = null;
		// 손을 떼면 잊는다. 터치는 손을 뗀 뒤에야 `mousedown`과 초점 이동이 오므로 그때 다시 적는다.
		const onPress = ({ target }: Event) => {
			pressed = target;
		};
		const onRelease = () => {
			pressed = null;
		};
		const onFocus = ({ target }: FocusEvent) => moveTo(target);
		const onLeave = ({ relatedTarget }: FocusEvent) => {
			if (relatedTarget === null && document.hasFocus()) moveTo(pressed);
		};
		report();
		editor.on("transaction", report);
		for (const type of PRESSES) window.addEventListener(type, onPress, true);
		for (const type of RELEASES) window.addEventListener(type, onRelease, true);
		document.addEventListener("focusin", onFocus);
		const { dom } = editor.view;
		dom.addEventListener("focusout", onLeave);
		return () => {
			editor.off("transaction", report);
			for (const type of PRESSES) window.removeEventListener(type, onPress, true);
			for (const type of RELEASES) window.removeEventListener(type, onRelease, true);
			document.removeEventListener("focusin", onFocus);
			dom.removeEventListener("focusout", onLeave);
			onChange(null);
		};
	}, [editor, onChange]);
}
