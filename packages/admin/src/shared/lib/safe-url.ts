/** core `SAFE_HREF`의 사본(기준은 core, `core-rules.test.ts`가 지킨다): `http:`·`https:`·`mailto:`, `/` 단일 상대 경로, `#` 조각. */
const SAFE_HREF = /^(?:https?:|mailto:|#|\/(?![/\\]))/i;

/** 주소를 다듬지 않고 적힌 그대로 검사한다. 빈 값·위험 스킴·앞쪽 공백·제어 문자는 거절한다. */
export function isSafeUrl(url: string): boolean {
	return SAFE_HREF.test(url) && [...url].every((char) => char > "\u001f" && char !== "\u007f");
}
