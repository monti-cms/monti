import { type PatternPart, partsOf, tokensOf } from "./pattern-parts";

/** 역참조 `\1`–`\9`, `\k<이름>`. */
const BACKREFERENCE = /^\\(?:[1-9]|k<)/;

const isLookaround = ({ isLook, branches }: PatternPart) => isLook && branches.length > 0;

/** 안에 수량자나 분기, 전후방탐색이 있는지. */
const isBranching = ({ branches }: PatternPart): boolean =>
	branches.length > 1 || branches.flat().some((part) => part.isQuantified || isLookaround(part) || isBranching(part));

/** 자신과 안에 든 조각 모두. */
const partsWithin = (part: PatternPart): PatternPart[] => [part, ...part.branches.flat().flatMap(partsWithin)];

/** 되풀이하는 횟수가 달라질 수 있는지. 같은 횟수만 되풀이하면(`{2}`) 나눌 자리가 하나뿐이다. */
const isRepeat = ({ min, max }: PatternPart) => max > 1 && max > min;

/** 되풀이하는 조각이 한 번에 지나는 글자들. */
const stepsOf = (part: PatternPart): bigint[] =>
	partsWithin(part).flatMap(({ branches, chars, isLook }) => (branches.length > 0 || isLook ? [] : [chars]));

const unionOf = (part: PatternPart) => stepsOf(part).reduce((all, chars) => all | chars, 0n);

/** `common`의 글자만으로 되풀이할 수 있고 그 글자를 모두 받는지. */
const repeatsOn = (part: PatternPart, common: bigint) =>
	isRepeat(part) && (common & ~unionOf(part)) === 0n && stepsOf(part).every((chars) => (chars & common) !== 0n);

/**
 * `common`의 글자만으로 한 반복에서 다른 반복까지 이어지는지. 그러면 같은 글자를 두 반복이 나눠 갖는 방법이 글자 수만큼 늘어난다.
 */
function hasChain(branches: PatternPart[][], common: bigint): boolean {
	let isFound = false;
	/** 앞선 반복에서 이 조각을 지나 다음으로 이어지는지. */
	const through = (isOpen: boolean, part: PatternPart): boolean => {
		if (repeatsOn(part, common)) {
			isFound ||= isOpen;
			return true;
		}
		const isInside = part.branches.map((branch) => branch.reduce(through, isOpen && !part.isLook)).includes(true);
		if (part.isLook || part.min === 0) return isOpen || (isInside && !part.isLook);
		return isInside || (isOpen && (part.chars & common) !== 0n);
	};
	for (const branch of branches) branch.reduce(through, false);
	return isFound;
}

/** 겹치는 글자로 이어지는 반복이 둘 이상 있는지. */
function hasOverlap(branches: PatternPart[][], parts: readonly PatternPart[]): boolean {
	const repeats = parts.filter(isRepeat).map(unionOf);
	const commons = new Set(repeats.flatMap((one, at) => repeats.slice(at + 1).map((other) => one & other)));
	return [...commons].some((common) => common !== 0n && hasChain(branches, common));
}

/**
 * 맞는 곳을 찾느라 오래 멈춰 있을 수 있는 정규식인지. 역참조가 있거나, 되풀이하는 그룹 안에 수량자나 분기, 전후방탐색이 있거나, 같은 글자를
 * 나눠 가질 수 있는 반복이 이어지면 그렇게 본다. `pattern`은 문법이 맞아야 한다.
 */
export function isRiskyPattern(pattern: string, flags: string): boolean {
	if (tokensOf(pattern).some((token) => BACKREFERENCE.test(token))) return true;
	const branches = partsOf(pattern, flags);
	const parts = branches.flat().flatMap(partsWithin);
	return parts.some((part) => part.max > 1 && isBranching(part)) || hasOverlap(branches, parts);
}
