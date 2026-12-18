type Key = { isComposing: boolean; keyCode: number };

/**
 * 입력기(한글 등)가 글자를 조합하는 중에 눌린 키. Safari는 조합을 끝내는 Enter를 isComposing 없이 keyCode 229로 보낸다.
 * React 이벤트는 `isComposing`을 `nativeEvent`에만 가지므로 둘을 함께 받는다. admin의 `shared/lib/keyboard.ts`와 같은 식이다.
 */
export function isComposingKey(event: Key | { nativeEvent: Key; keyCode: number }): boolean {
	const native = "nativeEvent" in event ? event.nativeEvent : event;
	return native.isComposing || event.keyCode === 229;
}
