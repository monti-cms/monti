// 끌어 옮기기(`@dnd-kit`)가 끝난 누름의 클릭을 막는다. 목록 표와 상태 줄 단추가 함께 쓴다.

/**
 * 끌기를 시작한 이 누름이 끝날 때 따라오는 클릭 하나를 삼킨다. 제자리에 놓거나 Escape로 취소한 뒤 오래 누르고 있어도 막는다.
 * 클릭이 오지 않으면 다음 누름에서 풀린다. 키보드 클릭(`detail === 0`)은 그대로 둔다.
 * 칸들이 `pointerdown`을 멈추고 dnd-kit은 `document`에서 듣기 때문에 `window` 캡처에서 막는다.
 */
export function swallowClickOfThisPress() {
	const armed = new AbortController();
	const options = { capture: true, signal: armed.signal };
	window.addEventListener(
		"click",
		(event) => {
			if (event.detail === 0) return;
			event.preventDefault();
			event.stopPropagation();
			armed.abort();
		},
		options,
	);
	window.addEventListener("pointerdown", () => armed.abort(), options);
}
