import { type ReactNode, useEffect, useRef } from "react";

/** 초점을 받을 수 있는 칸과 단추. */
const FOCUSABLE = "input, textarea, select, button, [contenteditable=true], [tabindex='0']";

/** 창에 들어선 내용. 그려진 뒤 첫 칸으로, 칸이 없으면 창으로 초점을 옮긴다. 늦게 불러오는 내용이면 불러온 뒤다. */
export function FocusFirst({ children }: { children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const { current } = box;
		if (!current || current.contains(document.activeElement)) return;
		const first = current.querySelector<HTMLElement>(FOCUSABLE) ?? current.closest<HTMLElement>('[role="dialog"]');
		first?.focus();
	}, []);
	return <div ref={box}>{children}</div>;
}
