import { isSameOriginPath } from "../shared/lib/same-origin-path.ts";

/**
 * 데모 앱 주소의 `?api=<경로>`: 픽스처 대신 붙을 서버. 링크 하나로 로그인 정보를 다른 사이트에 보내게 만들 수 없도록 같은 출처의 경로만
 * 받고, 나머지는 없는 것으로 본다.
 */
export function demoApiOf(search: string, origin: string): string | undefined {
	const api = new URLSearchParams(search).get("api");
	if (api === null || /[\s?#]/.test(api)) return undefined;
	return isSameOriginPath(api, origin) ? api : undefined;
}
