/**
 * 관리자 안의 경로(쿼리가 붙어도 된다)로 안전하게 쓸 수 있는지. `/` 하나로 시작하고, 풀 수 있고, 제어 문자가 없고, 경로에 `\`나
 * `.` · `..` 구간이 없어야 한다. 퍼센트 인코딩으로 감춘 것도 풀어서 본다. 브라우저는 주소 끝의 공백을 떼고 읽으므로(`/.. `은 `/`다) 공백으로
 * 끝나는 것도 받지 않는다.
 */
export function isSafeInnerPath(value: string): boolean {
	if (!/^\/(?!\/)/.test(value) || value.endsWith(" ")) return false;
	const [pathname = ""] = value.split(/[?#]/, 1);
	try {
		if (/\p{Cc}/u.test(decodeURIComponent(value))) return false;
		// 라우터는 경로를 풀어서 다시 주소로 읽으므로, 풀었을 때 끝에 오는 공백도 떨어진다.
		if (decodeURIComponent(pathname).endsWith(" ")) return false;
		const segments = pathname.split("/").map((segment) => decodeURIComponent(segment));
		return !segments.some((segment) => segment === "." || segment === ".." || segment.includes("\\"));
	} catch {
		return false;
	}
}
