import type { KeyboardEvent, SyntheticEvent } from "react";

const stop = (event: SyntheticEvent) => {
	event.preventDefault();
	event.stopPropagation();
};

// 버튼을 누르거나 링크를 따라가는 키만 막는다. Tab과 나머지 키는 그대로 간다: 컨트롤이 키보드를 지킨다.
const stopKey = (event: KeyboardEvent) => {
	if (event.key === "Enter" || event.key === " ") stop(event);
};

/**
 * 일하는 중이거나 스스로 꺼진(`aria-disabled`) 컨트롤이 받는 것: 누름을 내려가는 길에서 막는다.
 * `disabled` 속성이 아니라 `aria-disabled`라서 포커스는 그대로 남고, 그래서 브라우저는 여전히 누름을 보낸다.
 * 클릭, 가운데 버튼의 누름, Enter · Space를 모두 여기서 멈춘다. 링크는 가지 않고 폼은 보내지지 않는다.
 */
export const BUSY_GUARD = {
	onClickCapture: stop,
	onAuxClickCapture: stop,
	onKeyDownCapture: stopKey,
	onKeyUpCapture: stopKey,
};
