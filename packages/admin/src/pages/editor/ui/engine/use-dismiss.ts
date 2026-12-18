import { useEffect, useRef } from "react";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";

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

/** `Escape`를 누르면 `onEscape`를 부른다. 안에 열린 창이 있어 그것부터 닫혀야 하면 `held`를 준다. */
export function useEscape(held: boolean, onEscape: () => void): void {
	const live = useRef({ held, onEscape });
	live.current = { held, onEscape };
	useEffect(() => {
		// 안에 열린 창보다 먼저 받아야, 창이 닫힌 뒤에 바깥까지 함께 닫히지 않는다.
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || isComposingKey(event) || live.current.held) return;
			// 손잡이 메뉴가 열려 있으면 메뉴만 닫힌다.
			if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
			event.preventDefault();
			live.current.onEscape();
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, []);
}
