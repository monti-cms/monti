"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

/** 화면 가장자리와의 사이, 글자와 띄운 것의 사이. */
const EDGE = 8;
const GAP = 6;

/** `anchor`의 위에 놓고, 자리가 없으면 아래에 놓는다. 옆으로는 화면을 벗어나지 않는다. */
function place(popover: HTMLElement, anchor: Element) {
	const { left, top, bottom } = anchor.getClientRects()[0] ?? anchor.getBoundingClientRect();
	const { width, height } = popover.getBoundingClientRect();
	const furthest = document.documentElement.clientWidth - width - EDGE;
	const above = top - height - GAP;
	popover.style.left = `${Math.max(EDGE, Math.min(left, furthest))}px`;
	popover.style.top = `${above < EDGE ? bottom + GAP : above}px`;
}

/** `open`인 동안 `popover` 요소를 모든 것 위에 띄워 `anchor` 곁에 둔다. 화면이 움직이면 따라간다. */
export function usePopover<T extends HTMLElement>(open: boolean, anchor: RefObject<Element | null>) {
	const popover = useRef<T>(null);
	useLayoutEffect(() => {
		const element = popover.current;
		if (!open || !element) return;
		const follow = () => {
			if (anchor.current) place(element, anchor.current);
		};
		element.showPopover();
		follow();
		window.addEventListener("scroll", follow, { capture: true, passive: true });
		window.addEventListener("resize", follow);
		return () => {
			window.removeEventListener("scroll", follow, { capture: true });
			window.removeEventListener("resize", follow);
			if (element.isConnected) element.hidePopover();
		};
	}, [open, anchor]);
	return popover;
}
