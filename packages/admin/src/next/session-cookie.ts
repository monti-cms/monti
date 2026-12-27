/** `@monti-cms/http`가 세션 쿠키에 쓰는 기본 이름. */
export const SESSION_COOKIE = "monti_session";

/** `Cookie` 헤더에서 이름이 `name`인 첫 쿠키의 값. `@monti-cms/http`와 같은 규칙이라 값 안의 `=`는 그대로 둔다. */
export function readCookie(header: string | null, name: string): string | undefined {
	const prefix = `${name}=`;
	const pairs = (header ?? "").split(";").map((part) => part.trim());
	return pairs.find((pair) => pair.startsWith(prefix))?.slice(prefix.length);
}
