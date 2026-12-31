const QUANTIFIER = /[*+?]|\{(\d+)(?:,(\d*))?\}/y;
/** 역참조 `\1`–`\9`, `\k<이름>`. */
const BACKREFERENCE = /\\(?:[1-9]|k<)/y;
const GROUP_START = /\((?:\?(?:<?[=!]|:|<[^>]*>))?/y;
const LOOKAROUND = /^\(\?<?[=!]$/;
const CLASS = /\[(?:\\[\s\S]|[^\]\\])*\]/y;

/** `at`에서 시작하는 것만 찾는다. */
function matchAt(regex: RegExp, source: string, at: number): RegExpExecArray | null {
	regex.lastIndex = at;
	return regex.exec(source);
}

/** 두 번 넘게 되풀이할 수 있는 수량자가 `at`에 있는지. */
function repeatsAt(pattern: string, at: number): boolean {
	const quantifier = matchAt(QUANTIFIER, pattern, at);
	if (!quantifier) return false;
	const [mark, min, max = min] = quantifier;
	if (min === undefined) return mark !== "?";
	return max === "" || Number(max) > 1;
}

/** 열린 그룹마다, 안에 수량자나 분기, 전후방탐색이 있는지. 첫 칸은 식 전체다. */
type OpenGroups = boolean[];

function markLast(groups: OpenGroups): void {
	groups[groups.length - 1] = true;
}

function openGroup(groups: OpenGroups, start: string): void {
	if (LOOKAROUND.test(start)) markLast(groups);
	groups.push(false);
}

/** 그룹을 닫고 안에 수량자나 분기, 전후방탐색이 있었는지 알린다. 있었으면 바깥 그룹에도 있는 것이다. */
function closeGroup(groups: OpenGroups): boolean {
	const isBranching = groups.pop() === true;
	if (isBranching) markLast(groups);
	return isBranching;
}

/**
 * 맞는 곳을 찾느라 오래 멈춰 있을 수 있는 정규식인지. 역참조가 있거나, 되풀이하는 그룹 안에 수량자나 분기, 전후방탐색이 있으면 그렇게 본다.
 * `pattern`은 문법이 맞아야 한다.
 */
export function isRiskyPattern(pattern: string): boolean {
	const groups: OpenGroups = [false];
	let at = 0;
	while (at < pattern.length) {
		if (matchAt(BACKREFERENCE, pattern, at)) return true;
		const start = matchAt(GROUP_START, pattern, at)?.[0];
		if (start) openGroup(groups, start);
		else if (pattern[at] === ")") {
			if (closeGroup(groups) && repeatsAt(pattern, at + 1)) return true;
		} else if (pattern[at] === "|" || matchAt(QUANTIFIER, pattern, at)) markLast(groups);
		at += start?.length ?? skipped(pattern, at);
	}
	return false;
}

/** `at`에 있는 글자 하나의 길이. 이스케이프와 `[…]`는 통째로 한 글자다. */
function skipped(pattern: string, at: number): number {
	if (pattern[at] === "\\") return 2;
	return matchAt(CLASS, pattern, at)?.[0].length ?? 1;
}
