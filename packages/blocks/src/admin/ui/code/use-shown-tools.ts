"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

/** 포인터가 상자와 도구 행 사이의 틈을 지나는 동안 도구 행을 남겨 두는 시간. */
const GAP = 200;

/** 이 코드가 든 본문이 초점을 가졌는지. 다른 칸으로 가도 본문에서 고른 자리는 남는다. */
function useBodyFocus(frame: RefObject<HTMLElement | null>): boolean {
	const [isFocused, setFocused] = useState(false);
	useEffect(() => {
		const look = () => setFocused(frame.current !== null && document.activeElement?.contains(frame.current) === true);
		const leave = ({ relatedTarget }: FocusEvent) => relatedTarget === null && setFocused(false);
		look();
		document.addEventListener("focusin", look);
		document.addEventListener("focusout", leave);
		return () => {
			document.removeEventListener("focusin", look);
			document.removeEventListener("focusout", leave);
		};
	}, [frame]);
	return isFocused;
}

/** 도구 행을 보일 때인지: 포인터가 상자나 도구 행 위에 있거나, 커서가 이 코드에 있거나, 도구 행에 초점이 있다. */
export function useShownTools(frame: RefObject<HTMLElement | null>, hasCaret: boolean) {
	const [isOver, setOver] = useState(false);
	const [isInTools, setInTools] = useState(false);
	const isFocused = useBodyFocus(frame);
	const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(leaving.current), []);
	const hover = {
		onPointerEnter: () => {
			clearTimeout(leaving.current);
			setOver(true);
		},
		onPointerLeave: () => {
			clearTimeout(leaving.current);
			leaving.current = setTimeout(() => setOver(false), GAP);
		},
	};
	return {
		isShown: isOver || isInTools || (hasCaret && isFocused),
		hover,
		/** 도구 행을 감싼 칸에 거는 것. */
		tools: { ...hover, onFocus: () => setInTools(true), onBlur: () => setInTools(false) },
	};
}
