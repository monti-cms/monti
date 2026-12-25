import { safeNextPath } from "../pages/sign-in/index.ts";

/**
 * 보호 화면에서 로그인 화면으로 보낼 복귀 경로(`?next`)를 만든다.
 * `safeNextPath`와 같은 규칙을 공유하며, 결과가 기본 경로(`"/"`)면 생략한다.
 */
export function signInNextOf(href: string): string | undefined {
	const safe = safeNextPath(href);
	return safe === "/" ? undefined : safe;
}
