"use client";

import { type RefObject, useCallback, useEffect, useId, useSyncExternalStore } from "react";
import { ancestorsOf, scrollBehavior } from "./code-ref-dom";

interface Offset {
	top: number;
	left: number;
}

/** 코드로 옮겨 가기 전에 읽던 곳. */
interface ReturnSpot {
	owner: string;
	/** 누른 글자의 화면 안 자리. 옮겨 가며 펼친 것 때문에 글이 밀려도 이 자리로 돌아온다. */
	trigger: Offset;
	/** 글자나 코드 줄을 감싼 상자마다의 스크롤. */
	boxes: { box: HTMLElement; offset: Offset }[];
}

const placeOf = (element: HTMLElement): Offset => element.getBoundingClientRect();

/** 요소들을 감싼 상자들. 화면 전체를 움직이는 것은 뺀다. */
const boxesAround = (elements: readonly HTMLElement[]) =>
	[...new Set(elements.flatMap(ancestorsOf))].filter((box) => box !== document.scrollingElement);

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

/** `lines`로 옮겨 가기 전에 `trigger`가 있던 곳을 적어 두고(`leave`) 돌아온다(`goBack`). `isAway`면 돌아올 곳이 남아 있다. */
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
	const leave = (lines: readonly HTMLElement[]) => {
		const { current } = trigger;
		if (!current) return;
		const boxes = boxesAround([current, ...lines]).map((box) => ({
			box,
			offset: { top: box.scrollTop, left: box.scrollLeft },
		}));
		setSpot({ owner, trigger: placeOf(current), boxes });
	};
	const goBack = () => {
		const { current } = trigger;
		if (!current || !spot) return;
		const behavior = scrollBehavior();
		let { top, left } = placeOf(current);
		for (const { box, offset } of spot.boxes) {
			// 글자를 감싼 상자가 돌아가는 만큼 글자도 움직인다.
			if (box.contains(current)) {
				top += box.scrollTop - offset.top;
				left += box.scrollLeft - offset.left;
			}
			box.scrollTo({ ...offset, behavior });
		}
		window.scrollBy({ top: top - spot.trigger.top, left: left - spot.trigger.left, behavior });
		current.focus({ preventScroll: true });
		forget();
	};
	return { isAway, leave, goBack };
}
