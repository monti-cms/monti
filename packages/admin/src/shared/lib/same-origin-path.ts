/** 원문에 앞뒤 공백이나 제어 문자가 있는지. 브라우저는 주소를 풀 때 이것들을 조용히 지워, 검사한 모양과 다른 주소로 보낼 수 있다. */
export function hasHiddenCharacters(url: string): boolean {
	return url !== url.trim() || /\p{Cc}/u.test(url);
}

/**
 * `url`이 `origin` 안에 머무는 `/...` 경로인지. `//host`와 `/\host`는 같은 호스트를 가리켜도 받지 않는다. 브라우저가 상대 주소를 푸는
 * 기준(`base`)이 `origin`과 다르면(`<base href>`) 그 기준으로 풀어도 `origin`이어야 한다.
 */
export function isSameOriginPath(url: string, origin: string, base = origin): boolean {
	if (hasHiddenCharacters(url) || !/^\/(?![/\\])/.test(url)) return false;
	return [origin, base].every((from) => URL.canParse(url, from) && new URL(url, from).origin === origin);
}
