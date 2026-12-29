import { type RefObject, useLayoutEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button, input, select, textarea, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** 상자 안에서 초점을 받을 수 있는 첫 요소에 초점을 둔다. 꺼졌거나 숨은 요소는 초점을 받지 않아 지나친다. */
function focusFirst(box: HTMLElement): void {
	for (const element of box.querySelectorAll<HTMLElement>(FOCUSABLE)) {
		element.focus();
		if (document.activeElement === element) return;
	}
}

/**
 * 전체 화면 모드가 열리면 그 안으로 초점을 옮기고, 닫히면 연 단추로 되돌린다. 닫으면서 이미 다른 곳을 눌렀으면 그대로 둔다.
 * 돌려준 `ref`는 모드를 감싼 상자에 단다. `key`는 열린 모드이고, 닫혀 있으면 `undefined`다.
 */
export function useViewFocus(key: string | undefined): RefObject<HTMLDivElement | null> {
	const viewRef = useRef<HTMLDivElement>(null);
	const openerRef = useRef<HTMLElement | null>(null);

	useLayoutEffect(() => {
		const view = viewRef.current;
		const active = document.activeElement;
		if (key === undefined) {
			if (active === document.body) openerRef.current?.focus();
			openerRef.current = null;
			return;
		}
		if (!view || view.contains(active)) return;
		openerRef.current = active instanceof HTMLElement ? active : null;
		focusFirst(view);
	}, [key]);

	return viewRef;
}
