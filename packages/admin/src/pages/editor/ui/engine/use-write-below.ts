import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useEffect } from "react";
import { bodyEnd, isCustom } from "./block-edits.ts";
import { useCanvas } from "./body-host.tsx";

/** 아래에 이어 쓸 글줄이 없는 블록. */
const NOT_TEXT = new Set(["image", "file", "table", "codeBlock", "horizontalRule", "montiRawBlock"]);

/** 본문의 끝 블록이 글이 아니고 `y`가 그 아래면, 새 문단이 설 자리. 각주보다는 앞이다. */
function spotBelow({ state, view }: Editor, y: number): number | null {
	const end = bodyEnd(state.doc);
	const last = state.doc.resolve(end).nodeBefore;
	const element = last && (NOT_TEXT.has(last.type.name) || isCustom(last)) ? view.nodeDOM(end - last.nodeSize) : null;
	return element instanceof HTMLElement && y > element.getBoundingClientRect().bottom ? end : null;
}

/** 글이 아닌 끝 블록 아래의 빈 곳을 누르면 새 문단을 만들어 이어 쓴다. 본문 칸 바깥의 여백도 빈 곳이다. */
export function useWriteBelow(editor: Editor | null, readOnly: boolean): void {
	const canvas = useCanvas(editor);
	useEffect(() => {
		if (!editor || readOnly || !canvas) return;
		const root = editor.view.dom;
		const onMouseDown = (event: Event) => {
			if (!(event instanceof MouseEvent) || event.button !== 0) return;
			// 블록이나 제목을 누른 것이 아니라 본문을 감싼 칸의 빈 곳을 누른 것만 받는다.
			if (!(event.target instanceof Node) || !event.target.contains(root)) return;
			const at = spotBelow(editor, event.clientY);
			const paragraph = editor.schema.nodes.paragraph;
			if (at === null || !paragraph) return;
			event.preventDefault();
			event.stopPropagation();
			const tr = closeHistory(editor.state.tr).insert(at, paragraph.create());
			editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
			editor.view.focus();
		};
		canvas.addEventListener("mousedown", onMouseDown, true);
		return () => canvas.removeEventListener("mousedown", onMouseDown, true);
	}, [editor, readOnly, canvas]);
}
