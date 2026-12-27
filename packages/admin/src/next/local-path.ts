/** 경로를 풀어 볼 기준 출처. 결과의 출처가 이것과 다르면 이 사이트를 떠나는 주소다. */
const BASE = "http://monti.invalid";

/** 브라우저가 주소를 풀 때 지우거나 `/`로 읽는 문자: 공백과 ASCII 제어 문자, `\`. */
function isUnsafe(char: string): boolean {
	const code = char.charCodeAt(0);
	return code <= 0x20 || code === 0x7f || char === "\\";
}

/**
 * 이 사이트 안에 머무는 경로면 `Location` 헤더에 실을 수 있게 퍼센트 인코딩한 모양으로, 아니면 `null`. 풀고 난 모양도 다시 본다:
 * `/.//host`는 이 사이트의 경로로 풀리지만 `//host`로 적혀, 브라우저가 다른 사이트로 읽는다.
 */
export function localPath(value: string): string | null {
	if (!/^\/(?!\/)/.test(value) || [...value].some(isUnsafe)) return null;
	const url = new URL(value, BASE);
	const path = `${url.pathname}${url.search}${url.hash}`;
	return url.origin === BASE && !path.startsWith("//") ? path : null;
}

/** 관리자 API가 놓인 경로를 끝 슬래시 없이(`"/"`는 `""`) 돌려준다. 이 사이트의 순수한 경로가 아니면 오류를 던진다. */
export function assertApiPath(apiPath: string): string {
	const path = localPath(apiPath);
	if (path === null || /[?#]/.test(apiPath))
		throw new Error("안전하지 않은 API 경로다: `/api`처럼 이 사이트 안의 경로만 쓸 수 있다");
	return path.replace(/\/$/, "");
}
