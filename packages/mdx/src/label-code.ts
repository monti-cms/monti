// 지시자의 `[…]`는 인라인 코드 안의 대괄호도 짝으로 세고 `\[` · `\]`만 건너뛴다. 코드 안에서는 이스케이프가 풀리지 않으므로, 짝이
// 맞지 않는 대괄호는 이 파일의 규칙으로 적고 다시 읽는다: 대괄호 앞의 역슬래시를 두 배로 늘리고 하나를 더한다.

const ESCAPED = /(\\*)\\([[\]])/g;

/** 그대로 적어도 `[…]`가 코드 안에서 끝나거나 열린 채 남지 않는지. */
function isBalanced(code: string): boolean {
	let open = 0;
	for (const [, bracket] of code.matchAll(/([[\]])/g)) {
		open += bracket === "[" ? 1 : -1;
		if (open < 0) return false;
	}
	return open === 0;
}

/** 지시자의 `[…]` 안에 적을 인라인 코드. */
export function escapeLabelCode(code: string): string {
	if (isBalanced(code) && !/\\[[\]]/.test(code)) return code;
	return code.replace(/(\\*)([[\]])/g, "$1$1\\$2");
}

/** 지시자의 `[…]` 안에서 읽은 인라인 코드의 본래 글자. */
export function unescapeLabelCode(code: string): string {
	return code.replace(ESCAPED, (whole, slashes: string, bracket: string) =>
		slashes.length % 2 === 0 ? slashes.slice(slashes.length / 2) + bracket : whole,
	);
}
