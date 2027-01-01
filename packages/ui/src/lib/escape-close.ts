import type { KeyboardEvent } from "react";
import { isComposingKey } from "./keyboard.ts";

/** 이 안에서 누른 Escape로 판 하나만 닫는 `onKeyDown`. 안에서 연 메뉴 · 고르기가 쓴 Escape는 건드리지 않는다. */
export function closeOnEscape(onClose: (() => void) | undefined) {
	return (event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
		// 판에서 연 메뉴 · 고르기 · 확인 창은 판 밖에 그려지지만 React로는 이 안에서 올라온다. 그것들의 Escape는 저마다 닫는 데 쓴다.
		if (!event.currentTarget.contains(event.target as Node)) return;
		event.preventDefault();
		// 닫기 전에 묻는 확인 창이 바로 뜨면 같은 키 입력이 `document`까지 올라가 그 창을 닫는다.
		event.stopPropagation();
		onClose?.();
	};
}
