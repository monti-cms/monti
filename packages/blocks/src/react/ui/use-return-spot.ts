"use client";

import { type RefObject, useCallback, useEffect, useId, useSyncExternalStore } from "react";
import { scrollBehavior } from "./code-ref-dom";

/** 코드로 옮겨 가기 전에 읽던 곳. `top`은 그때 누른 글자의 화면 안 높이다. */
interface ReturnSpot {
	owner: string;
	top: number;
}

/** 마지막으로 옮겨 간 연결의 것 하나만 둔다. */
let spot: ReturnSpot | null = null;
const listeners = new Set<() => void>();

function setSpot(next: ReturnSpot | null) {
	spot = next;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** `trigger`가 있던 곳을 적어 두고(`leave`) 돌아온다(`goBack`). `isAway`면 돌아올 곳이 남아 있다. */
export function useReturnSpot(trigger: RefObject<HTMLElement | null>) {
	const owner = useId();
	const isAway = useSyncExternalStore(
		subscribe,
		() => spot?.owner === owner,
		() => false,
	);
	const forget = useCallback(() => {
		if (spot?.owner === owner) setSpot(null);
	}, [owner]);
	useEffect(() => forget, [forget]);
	const leave = () => {
		if (trigger.current) setSpot({ owner, top: trigger.current.getBoundingClientRect().top });
	};
	const goBack = () => {
		const { current } = trigger;
		if (!current || !spot) return;
		window.scrollBy({ top: current.getBoundingClientRect().top - spot.top, behavior: scrollBehavior() });
		current.focus({ preventScroll: true });
		forget();
	};
	return { isAway, leave, goBack };
}
