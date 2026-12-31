"use client";

import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

/** 숨긴 패널(`data-reveal`)에 보내 그 패널을 보이게 하는 이벤트. */
export const REVEAL = "monti:reveal";

/** 안의 숨긴 패널이 `monti:reveal`을 받으면 `show`에 그 차례를 넘긴다. `show`는 상태를 바꾸는 함수여야 한다. */
export function useReveal(show: (index: number) => void) {
	const root = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const { current } = root;
		const reveal = (event: Event) => {
			if (!(event.target instanceof HTMLElement) || event.target.dataset.reveal === undefined) return;
			const index = Number(event.target.dataset.reveal);
			event.stopPropagation();
			// 보낸 쪽이 바로 이어서 그 자리로 옮겨 가므로 곧바로 그린다.
			flushSync(() => show(index));
		};
		current?.addEventListener(REVEAL, reveal);
		return () => current?.removeEventListener(REVEAL, reveal);
	}, [show]);
	return root;
}
