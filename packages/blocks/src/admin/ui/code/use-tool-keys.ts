"use client";

import { type KeyboardEvent as ReactKeyboardEvent, type RefObject, useEffect, useRef } from "react";

const BUTTON = "button:not(:disabled)";

const isPlainTab = ({ key, shiftKey, altKey, ctrlKey, metaKey, isComposing }: KeyboardEvent) =>
	key === "Tab" && !shiftKey && !altKey && !ctrlKey && !metaKey && !isComposing;

/** 이 키를 여기서 다 쓴다. */
function take(event: Pick<Event, "preventDefault" | "stopPropagation">): void {
	event.preventDefault();
	event.stopPropagation();
}

export interface ToolKeysInput {
	frame: RefObject<HTMLElement | null>;
	/** 커서가 이 코드에 있는지. */
	hasCaret: boolean;
	/** 도구 행에서 판을 열었는지. 그동안의 키는 그 판이 받는다. */
	hasPanel: boolean;
	/** 본문으로 초점을 돌려준다. */
	onLeave: () => void;
}

/**
 * 키보드로 본문과 도구 행을 오가는 길. 도구 행은 본문 밖에 떠 있어 문서의 Tab 차례로는 닿기 전에 사라지므로, 코드에서 누른 Tab을 첫 버튼으로
 * 보내고 Escape와 첫 버튼의 Shift+Tab은 본문으로 돌려보낸다. 본문에서 고른 글자는 그대로 남는다.
 */
export function useToolKeys({ frame, hasCaret, hasPanel, onLeave }: ToolKeysInput) {
	const tools = useRef<HTMLDivElement>(null);
	const first = () => tools.current?.querySelector<HTMLElement>(BUTTON);
	const enter = useRef<(event: KeyboardEvent) => void>(undefined);
	enter.current = (event) => {
		const { target } = event;
		if (!isPlainTab(event)) return;
		const isInBody = target instanceof HTMLElement && target.isContentEditable && target.contains(frame.current);
		const button = isInBody ? first() : null;
		if (!button) return;
		take(event);
		button.focus({ preventScroll: true });
	};
	useEffect(() => {
		if (!hasCaret) return;
		const press = (event: KeyboardEvent) => enter.current?.(event);
		document.addEventListener("keydown", press, true);
		return () => document.removeEventListener("keydown", press, true);
	}, [hasCaret]);
	/** 버튼의 말풍선이 떠 있으면 Escape를 말풍선이 먼저 받으므로 내려가는 길에 듣는다. */
	const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLDivElement>) => {
		const { key, shiftKey, target, currentTarget, nativeEvent } = event;
		// 판에서 누른 키도 React 나무를 따라 여기까지 올라온다.
		if (hasPanel || nativeEvent.isComposing || !currentTarget.contains(target as Node)) return;
		if (key !== "Escape" && !(key === "Tab" && shiftKey && target === first())) return;
		take(event);
		onLeave();
	};
	return { ref: tools, onKeyDownCapture };
}
