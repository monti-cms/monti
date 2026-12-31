/** 정규식을 이루는 조각 하나. 글자 하나이거나 `branches`를 가진 그룹이다. */
export interface PatternPart {
	/** 맞을 수 있는 글자들. 견본 글자마다 비트 하나다. */
	chars: bigint;
	/** 그룹 안을 `|`로 나눈 것들. 글자면 비어 있다. */
	branches: PatternPart[][];
	/** 글자를 쓰지 않고 살피기만 하는지(`^`, `\b`, 전후방탐색). */
	isLook: boolean;
	isQuantified: boolean;
	min: number;
	max: number;
}

const TOKEN =
	/\((?:\?(?:<?[=!]|:|<[^>]*>))?|\[(?:\\[\s\S]|[^\]\\])*\]|\\(?:u\{[^}]*\}|u[\da-f]{4}|x[\da-f]{2}|c[a-z]|p\{[^}]*\}|k<|[\s\S])|(?:[*+?]|\{\d+(?:,\d*)?\})\??|[\s\S]/giu;
const QUANTIFIER = /^(?:[*+?]|\{\d)/;
/** 기호로 적은 수량자의 최소와 최대 횟수. 비어 있으면 끝이 없다. */
const SIGNS: Readonly<Record<string, readonly string[]>> = { "*": ["0", ""], "+": ["1", ""], "?": ["0", "1"] };
const LOOKAROUND = /^\(\?<?[=!]/;
const ANCHOR = /^(?:[$^]|\\b)/i;
const ESCAPED_CHAR = /\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2}))/gi;

const PROPERTY = /\\p/i;

const LAST_CODE = 0x10ffff;
const codesFrom = (start: number, end: number) => Array.from({ length: end - start }, (_, at) => start + at);
/** 아스키가 아닌 빈칸이 이어지는 곳마다의 첫 글자와, 끝난 다음 글자. */
const SPACE_EDGES = [
	0xa0, 0xa1, 0x1680, 0x1681, 0x2000, 0x200b, 0x2028, 0x202a, 0x202f, 0x2030, 0x205f, 0x2060, 0x3000, 0x3001, 0xfeff,
	0xff00,
];
const COMMON_CODES = [...codesFrom(0, 0x80), ...SPACE_EDGES];

/** 유니코드 속성(`\p{…}`)을 견주는 조각의 최대 가짓수. 하나를 견줄 때마다 유니코드 전체를 훑는다. */
const MAX_PROPERTIES = 8;
/** 한 가지 글자만 있는 판의 첫 글자와, 판마다 글자로 쓰지 않는 끝의 둘. */
const planeEdges = (start: number, end: number) =>
	codesFrom(start, end).flatMap((plane) => [0, 0xfffe, 0xffff].map((at) => plane * 0x10000 + at));
/**
 * 유니코드 글자를 번호 차례로 모두 이은 것. 서로게이트는 뺀다. 4–13판에는 배정한 글자가 없고 15–16판은 모두 사용자 정의 글자라, 성질이 같은
 * 것마다 하나씩만 둔다.
 */
const everyChar = () =>
	[
		codesFrom(0x80, 0xd800),
		codesFrom(0xe000, 0x40000),
		planeEdges(4, 14),
		codesFrom(0xe0000, 0xe1001),
		[0xefffe, 0xeffff],
		planeEdges(15, 17),
	]
		.flat()
		.map((code) => String.fromCodePoint(code))
		.join("");
let unicode: string | undefined;
/** 견본에 걸리지 않은 글자들을 대신하는 것. 글자로 쓰지 않는 번호라, 무엇을 뺀 나머지(`[^…]`, `.`)만 맞는다. */
const UNSAMPLED = "\uffff";

/** 괄호와 수량자, 이스케이프, `[…]`를 통째로 한 토큰으로 나눈다. */
export const tokensOf = (pattern: string): string[] => pattern.match(TOKEN) ?? [];

const plainFlags = (flags: string) => flags.replace(/[gy]/g, "");

/** 토큰이 맞는 글자가 이어지는 곳마다의 첫 글자와, 끝난 다음 글자. */
function edgesOf(token: string, flags: string): number[] {
	unicode ??= everyChar();
	const text = unicode;
	return [...text.matchAll(new RegExp(`(?:${token})+`, `${plainFlags(flags)}g`))].flatMap(({ 0: run, index }) =>
		[index, index + run.length].flatMap((at) => text.codePointAt(at) ?? []),
	);
}

/** 정규식에 적은 서로 다른 유니코드 속성들. 반복이 하나뿐이면 견줄 것이 없다. */
function propertiesOf(pattern: string): string[] {
	const tokens = tokensOf(pattern);
	if (tokens.filter((token) => QUANTIFIER.test(token)).length < 2) return [];
	return [...new Set(tokens.filter((token) => PROPERTY.test(token)))];
}

/**
 * 조각들이 같은 글자에 맞는지 견줄 글자들. 맞는 글자가 이어지다 끊기는 곳을 모두 넣으므로, 겹치는 글자가 있으면 반드시 걸린다.
 */
function samplesOf(pattern: string, flags: string, properties: readonly string[]): string[] {
	const escaped = [...pattern.matchAll(ESCAPED_CHAR)].map(([, ...codes]) => Number.parseInt(codes.join(""), 16));
	const written = [...pattern, ...pattern.split("")].map((char) => char.codePointAt(0) ?? 0);
	const near = [...written, ...escaped].flatMap((code) => [code, Math.min(code + 1, LAST_CODE)]);
	const codes = [...COMMON_CODES, ...near, ...properties.flatMap((token) => edgesOf(token, flags))];
	return [...new Set(codes.map((code) => String.fromCodePoint(code))), UNSAMPLED];
}

/**
 * 토큰이 맞는 글자들을 찾는 함수. 견본에 맞는 것이 없으면 `UNSAMPLED`의 비트만 켠다. 유니코드 속성이 너무 많으면 훑지 않고 무엇이든 맞는다고
 * 본다.
 */
function charFinder(pattern: string, flags: string): (token: string) => bigint {
	const properties = propertiesOf(pattern);
	const isCrowded = properties.length > MAX_PROPERTIES;
	const samples = samplesOf(pattern, flags, isCrowded ? [] : properties);
	return (token) => {
		if (isCrowded && PROPERTY.test(token)) return (1n << BigInt(samples.length)) - 1n;
		const regex = new RegExp(`^(?:${token})$`, plainFlags(flags));
		return BigInt(`0b${samples.map((char) => Number(regex.test(char))).join("")}`) || 1n;
	};
}

function countsOf(quantifier: string): Pick<PatternPart, "min" | "max"> {
	const [min, max = min] = SIGNS[quantifier[0]] ?? quantifier.slice(1, quantifier.indexOf("}")).split(",");
	return { min: Number(min), max: Number(max || Infinity) };
}

/** 토큰을 앞에서부터 읽어 나가는 자리. */
interface Source {
	tokens: readonly string[];
	at: number;
	charsOf: (token: string) => bigint;
}

function readPart(source: Source): PatternPart {
	const token = source.tokens[source.at++];
	const isGroup = token.startsWith("(");
	const branches = isGroup ? readBranches(source) : [];
	const chars = isGroup ? 0n : source.charsOf(token);
	const isLook = LOOKAROUND.test(token) || ANCHOR.test(token);
	const quantifier = source.tokens[source.at] ?? "";
	if (!QUANTIFIER.test(quantifier)) return { chars, branches, isLook, isQuantified: false, min: 1, max: 1 };
	source.at++;
	return { chars, branches, isLook, isQuantified: true, ...countsOf(quantifier) };
}

/** 그룹을 닫는 괄호나 끝까지 읽는다. */
function readBranches(source: Source): PatternPart[][] {
	const branches: PatternPart[][] = [[]];
	while (source.at < source.tokens.length && source.tokens[source.at] !== ")") {
		if (source.tokens[source.at] === "|") {
			source.at++;
			branches.push([]);
		} else branches[branches.length - 1].push(readPart(source));
	}
	source.at++;
	return branches;
}

/** 문법이 맞는 정규식을 조각으로 나눈다. 바깥 배열은 `|`로 나눈 것들이다. */
export const partsOf = (pattern: string, flags: string): PatternPart[][] =>
	readBranches({ tokens: tokensOf(pattern), at: 0, charsOf: charFinder(pattern, flags) });
