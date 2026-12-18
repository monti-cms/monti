import { useEffect, useRef } from "react";
import { isComposingKey } from "./keyboard.ts";

/**
 * 화면 전체의 Escape 키. `active`일 때만 `window`에서 bubble 단계로 듣는다. 처리기는 늘 최신 것을 부른다.
 * 창이나 메뉴가 Escape를 먼저 처리했거나(`defaultPrevented`) 한글을 조합하는 중이면 아무것도 하지 않는다.
 */
export function useEscapeKey(active: boolean, onEscape: (event: KeyboardEvent) => void) {
	const handleRef = useRef(onEscape);
	handleRef.current = onEscape;
	useEffect(() => {
		if (!active) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (isComposingKey(event)) return;
			handleRef.current(event);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [active]);
}
