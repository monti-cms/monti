import { useSyncExternalStore } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";

const subscribe = (change: () => void) => {
	const query = window.matchMedia(REDUCE);
	query.addEventListener("change", change);
	return () => query.removeEventListener("change", change);
};

/** 움직임을 줄였는지. 서버와 하이드레이션 첫 그림에서는 아직 모르므로 null이다. */
export function useReducedMotion(): boolean | null {
	return useSyncExternalStore<boolean | null>(
		subscribe,
		() => window.matchMedia(REDUCE).matches,
		() => null,
	);
}
