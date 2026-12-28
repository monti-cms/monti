/**
 * 관리자 안의 경로(쿼리가 붙어도 된다)로 안전하게 쓸 수 있는지. `/` 하나로 시작하고, 풀 수 있고, 제어 문자가 없고, 경로에 `\`나
 * `.` · `..` 구간이 없어야 한다. 퍼센트 인코딩으로 감춘 것도 풀어서 본다.
 */
export function isSafeInnerPath(value: string): boolean {
	if (!/^\/(?!\/)/.test(value)) return false;
	const [pathname = ""] = value.split(/[?#]/, 1);
	try {
		if (/\p{Cc}/u.test(decodeURIComponent(value))) return false;
		const segments = pathname.split("/").map((segment) => decodeURIComponent(segment));
		return !segments.some((segment) => segment === "." || segment === ".." || segment.includes("\\"));
	} catch {
		return false;
	}
}
