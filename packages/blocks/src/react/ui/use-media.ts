"use client";

import { useCallback, useSyncExternalStore } from "react";

/** 스타일의 `@media`와 같은 조건. */
const NARROW = "(max-width: 639.98px)";
const TOUCH = "(hover: none), (pointer: coarse)";

/** 화면이 조건에 맞는지. 서버에서는 맞지 않는 것으로 본다. */
function useMedia(condition: string): boolean {
	const subscribe = useCallback(
		(onChange: () => void) => {
			const query = window.matchMedia(condition);
			query.addEventListener("change", onChange);
			return () => query.removeEventListener("change", onChange);
		},
		[condition],
	);
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia(condition).matches,
		() => false,
	);
}

/** 좁은 화면인지. */
export const useNarrow = (): boolean => useMedia(NARROW);

/** 올려 둘 마우스가 없는 터치 기기인지. */
export const useTouch = (): boolean => useMedia(TOUCH);
