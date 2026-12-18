import type { Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { useEscapeKey } from "../../../../shared/lib/use-escape-key.ts";
import { useCanvas } from "./body-host.tsx";

/** 본문에서 띄운 것들이 서는 자리. 본문 밖에 그려지지만 본문을 벗어난 것으로 보지 않는다. */
const FLOATING = '[data-slot="anchored"], [data-monti-surface="popover"]';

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

/**
 * 본문에서 띄운 것을 닫는 Escape. 본문 · 띄운 것 · 스크롤 칸에서 눌렀거나 초점이 아무 데도 없을 때만 받는다(발행본 보기에서 링크를
 * 누르면 초점이 스크롤 칸으로 갈 수 있다). 안에 열린 메뉴 · 팝오버가 먼저 닫히며 쓴 Escape(`defaultPrevented`)는 받지 않는다.
 */
export function useFloatingEscape(editor: Editor, onEscape: () => void): void {
	const canvas = useCanvas(editor);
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
