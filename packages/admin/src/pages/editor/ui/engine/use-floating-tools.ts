import { NodeSelection, type Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { linkAround, markAt } from "./mark-edits.ts";
import { useOutsidePress } from "./use-dismiss.ts";

/** 글자 곁에 뜨는 것: 고른 글자의 서식 막대나 링크 하나의 카드, 맞춤 마크 하나의 카드. */
export type FloatingTool =
	| { kind: "bar" }
	| { kind: "link"; pos: number }
	| { kind: "mark"; pos: number; type: string };

/** 지금 고른 것에 맞는 도구. 커서가 링크나 속성이 있는 맞춤 마크에 있으면 카드(링크가 먼저다), 글자를 골랐으면 막대다. */
function toolFor(editor: Editor, hasCard: (type: string) => boolean): FloatingTool | null {
	const { doc, selection } = editor.state;
	const { empty, from, to } = selection;
	const isBlank = selection instanceof NodeSelection || doc.textBetween(from, to, " ").trim() === "";
	// 코드 안의 마크는 코드 블록 편집기의 막대가 고치므로 카드를 띄우지 않는다.
	if (editor.isActive("codeBlock")) return isBlank ? null : { kind: "bar" };
	if (empty) {
		if (linkAround(editor.state, from)) return { kind: "link", pos: from };
		const type = markAt(editor.state, from, hasCard);
		return type === null ? null : { kind: "mark", pos: from, type };
	}
	return isBlank ? null : { kind: "bar" };
}

/** 읽기 전용에서 마우스로 누른 링크의 자리. 글쇠나 새 탭으로 여는 누름은 브라우저가 그대로 연다. */
function pressedLink(editor: Editor, event: MouseEvent): number | null {
	if (event.detail === 0 || event.metaKey || event.ctrlKey || event.shiftKey) return null;
	const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
	// 각주 표시와 파일 카드(읽기 전용에서 새 창으로 여는 링크)는 링크 카드를 띄우지 않고 제 할 일을 한다.
	if (!link || link.matches("[data-monti-footnote-ref]") || link.closest("[data-monti-file]")) return null;
	return editor.view.posAtDOM(link, 0);
}

/**
 * 고른 것을 따라 글자 곁의 도구를 띄우고, 본문 밖을 누르면 닫는다. 읽기 전용에는 커서가 없어 누른 링크의 카드만 띄운다. `hasCard`는 카드를
 * 띄울 맞춤 마크인지 답한다.
 */
export function useFloatingTools(editor: Editor | null, readOnly: boolean, hasCard: (type: string) => boolean) {
	const accepts = useRef(hasCard);
	accepts.current = hasCard;
	const [tool, setTool] = useState<FloatingTool | null>(null);
	/** `Escape`로 닫은 때의 고른 자리. 초점만 본문으로 돌아와서는 다시 띄우지 않는다. */
	const closed = useRef<Selection | null>(null);
	useEffect(() => {
		if (!editor) return;
		const follow = () => {
			const { selection } = editor.state;
			if (closed.current?.eq(selection)) return;
			closed.current = null;
			setTool(toolFor(editor, (type) => accepts.current(type)));
		};
		const onClick = (event: MouseEvent) => {
			const pos = pressedLink(editor, event);
			if (pos !== null) event.preventDefault();
			setTool(pos === null ? null : { kind: "link", pos });
		};
		const { dom } = editor.view;
		if (readOnly) dom.addEventListener("click", onClick);
		else editor.on("selectionUpdate", follow).on("focus", follow);
		return () => {
			dom.removeEventListener("click", onClick);
			editor.off("selectionUpdate", follow).off("focus", follow);
		};
	}, [editor, readOnly]);
	useOutsidePress(editor?.view.dom ?? null, tool !== null, () => setTool(null));
	const close = () => {
		closed.current = editor?.state.selection ?? null;
		setTool(null);
	};
	return { tool, close };
}
