import { markDialogEscapeHandled } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { useEscapeKey } from "../../../../shared/lib/use-escape-key.ts";
import { useCanvas } from "./body-host.tsx";

/**
 * 본문에서 띄운 것들이 서는 자리. 본문 밖에 그려지지만 본문을 벗어난 것으로 보지 않는다. 판 모서리의 상단 막대와 원문 머리도 스크롤하면
 * 떠 있는 판(`popover`)이 되지만 본문이 띄운 것이 아니므로 뺀다.
 */
export const FLOATING =
	'[data-slot="anchored"], [data-monti-surface="popover"]:not([data-slot^="editor-topbar"], [data-slot="source-split-header"])';

export const isFloating = (target: EventTarget | null) =>
	target instanceof Element && target.closest(FLOATING) !== null;

/** 떠 있는 것을 닫는 일: 본문과 떠 있는 것들 밖을 누르면 `onDismiss`를 부른다. */
export function useOutsidePress(root: Element | null, open: boolean, onDismiss: () => void): void {
	const dismiss = useRef(onDismiss);
	dismiss.current = onDismiss;
	useEffect(() => {
		if (!open || !root) return;
		const onPointerDown = ({ target }: PointerEvent) => {
			if (!isFloating(target) && !root.contains(target as Node | null)) dismiss.current();
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => document.removeEventListener("pointerdown", onPointerDown, true);
	}, [root, open]);
}

/** 본문마다 지금 떠 있는 것을 닫는 일. */
const floating = new WeakMap<Editor, () => void>();

/**
 * 본문에서 누른 Escape로 떠 있는 것을 닫고, 닫았으면 `true`를 돌려준다. 고칠 수 있는 본문에서는 ProseMirror가 Escape에 늘
 * `preventDefault()`를 불러 `useEscapeKey`가 받지 않으므로, 본문의 글쇠 처리기(`handleKeyDown`)가 이것을 부른다.
 */
export function escapeFromBody(editor: Editor | null, event: KeyboardEvent): boolean {
	if (!editor || event.key !== "Escape" || isComposingKey(event)) return false;
	const close = floating.get(editor);
	if (!close) return false;
	markDialogEscapeHandled(event);
	close();
	return true;
}

/**
 * 본문에서 띄운 것을 닫는 Escape. 고칠 수 있는 본문에서 누른 것은 `escapeFromBody`로 온다. 그 밖에는 본문 · 띄운 것 · 스크롤 칸에서
 * 눌렀거나 초점이 아무 데도 없을 때만 받는다(발행본 보기에서 링크를 누르면 초점이 스크롤 칸으로 갈 수 있다). 안에 열린 메뉴 · 팝오버가
 * 먼저 닫히며 쓴 Escape(`defaultPrevented`)는 받지 않는다.
 */
export function useFloatingEscape(editor: Editor, onEscape: () => void): void {
	const canvas = useCanvas(editor);
	const latest = useRef(onEscape);
	latest.current = onEscape;
	useEffect(() => {
		floating.set(editor, () => latest.current());
		return () => {
			floating.delete(editor);
		};
	}, [editor]);
	useEscapeKey(true, (event) => {
		const { target } = event;
		const ours =
			target === document.body ||
			target === canvas ||
			isFloating(target) ||
			(target instanceof Node && editor.view.dom.contains(target));
		if (!ours) return;
		event.preventDefault();
		onEscape();
	});
}
