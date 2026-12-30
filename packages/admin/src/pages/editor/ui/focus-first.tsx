import { type ReactNode, useEffect, useRef } from "react";

/** 초점을 받을 수 있는 칸과 단추. */
const FOCUSABLE = "input, textarea, select, button, [contenteditable=true], [tabindex='0']";

/** 이미 열린 창 안에 들어선 내용. `active`면 그려진 뒤 첫 칸으로 초점을 옮긴다. 늦게 불러오는 내용이면 불러온 뒤다. */
export function FocusFirst({ active, children }: { active: boolean; children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const { current } = box;
		if (active && !current?.contains(document.activeElement)) current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
	}, [active]);
	return <div ref={box}>{children}</div>;
}
