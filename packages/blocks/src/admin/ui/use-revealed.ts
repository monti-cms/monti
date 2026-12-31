"use client";

import { type RefObject, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { REVEAL } from "../../react/ui/use-reveal";

/**
 * `ref` 안의 숨은 것을 보이라는 이벤트(`monti:reveal`)를 받으면 `show`를 부르고 곧바로 그린다. 보낸 쪽이 이어서 그 자리로 옮겨 간다. 겹쳐 가린
 * 바깥의 접기와 탭도 함께 펼쳐야 하므로 이벤트를 막지 않는다.
 */
export function useRevealed(ref: RefObject<HTMLElement | null>, show: (target: Element, detail: unknown) => void) {
	const live = useRef(show);
	live.current = show;
	useEffect(() => {
		const { current } = ref;
		const listen = ({ target, detail }: CustomEventInit & Pick<Event, "target">) => {
			if (target instanceof Element) flushSync(() => live.current(target, detail));
		};
		current?.addEventListener(REVEAL, listen);
		return () => current?.removeEventListener(REVEAL, listen);
	}, [ref]);
}
