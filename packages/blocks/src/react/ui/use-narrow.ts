"use client";

import { useSyncExternalStore } from "react";

/** 스타일의 `@media`와 같은 폭. */
const NARROW = "(max-width: 639.98px)";

function subscribe(onChange: () => void) {
	const query = window.matchMedia(NARROW);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

/** 좁은 화면인지. 서버에서는 넓은 화면으로 본다. */
export const useNarrow = (): boolean =>
	useSyncExternalStore(
		subscribe,
		() => window.matchMedia(NARROW).matches,
		() => false,
	);
