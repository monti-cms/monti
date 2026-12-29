import { useSyncExternalStore } from "react";

/** Tailwind의 `max-lg`와 같은 너비. 이보다 좁으면 `PageShell`의 오른쪽 패널이 본문 위로 겹친다. */
const NARROW = "(width < 64rem)";

const subscribe = (change: () => void) => {
	const query = window.matchMedia(NARROW);
	query.addEventListener("change", change);
	return () => query.removeEventListener("change", change);
};

/** 창이 `lg`보다 좁은지. 서버와 하이드레이션 첫 그림에서는 넓은 것으로 본다. */
export function useNarrowWindow(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia(NARROW).matches,
		() => false,
	);
}
