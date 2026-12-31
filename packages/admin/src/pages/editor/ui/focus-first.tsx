import { type ReactNode, useEffect, useRef } from "react";

/** 초점을 받을 수 있는 칸과 단추. */
const FOCUSABLE = ":is(input, textarea, select, button):enabled, [contenteditable=true], [tabindex='0']";

/** 창에 들어선 내용. 그려진 뒤 첫 칸으로, 초점을 받는 칸이 없으면 창으로 초점을 옮긴다. 늦게 불러오는 내용이면 불러온 뒤다. */
export function FocusFirst({ children }: { children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const { current } = box;
		if (!current) return;
		const isInside = () => current.contains(document.activeElement);
		if (isInside()) return;
		// 숨은 칸처럼 `focus()`를 듣지 않는 것도 있어, 초점이 들어왔는지 보고 다음으로 넘어간다.
		for (const each of current.querySelectorAll<HTMLElement>(FOCUSABLE)) {
			each.focus();
			if (isInside()) return;
		}
		current.closest<HTMLElement>('[role="dialog"]')?.focus();
	}, []);
	return <div ref={box}>{children}</div>;
}
