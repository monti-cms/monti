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
const codesFrom = (start: number, end: number, step: number) =>
	Array.from({ length: Math.ceil((end - start) / step) }, (_, at) => start + at * step);
/** 아스키 전부와, 아스키가 아닌 빈칸이 이어지는 곳마다의 첫 글자. */
const COMMON_CODES = [...codesFrom(0, 0x80, 1), 0xa0, 0x1680, 0x2000, 0x2028, 0x202f, 0x205f, 0x3000, 0xfeff];
/** 유니코드 속성(`\p{…}`)이 맞는 글자를 찾는 성긴 견본. 다섯 글자 넘게 이어진 것은 모두 걸린다. */
const PROPERTY_CODES = codesFrom(0x80, 0x20000, 5);
/** 견본에 걸리지 않은 글자들을 대신하는 것. 글자로 쓰지 않는 번호라, 무엇을 뺀 나머지(`[^…]`, `.`)만 맞는다. */
const UNSAMPLED = "\uffff";

/** 괄호와 수량자, 이스케이프, `[…]`를 통째로 한 토큰으로 나눈다. */
export const tokensOf = (pattern: string): string[] => pattern.match(TOKEN) ?? [];

/**
 * 두 조각이 같은 글자에 맞는지 견줄 글자들. 정규식에 적은 글자와 그 다음 글자를 넣으므로, 범위끼리는 겹치는 곳이 있으면 반드시 걸린다.
 */
function samplesOf(pattern: string): string[] {
	const escaped = [...pattern.matchAll(ESCAPED_CHAR)].map(([, ...codes]) => Number.parseInt(codes.join(""), 16));
	const written = [...pattern, ...pattern.split("")].map((char) => char.codePointAt(0) ?? 0);
	const near = [...written, ...escaped].flatMap((code) => [code, Math.min(code + 1, LAST_CODE)]);
	const codes = [...COMMON_CODES, ...near, ...(PROPERTY.test(pattern) ? PROPERTY_CODES : [])];
	return [...new Set(codes.map((code) => String.fromCodePoint(code))), UNSAMPLED];
}

/** 토큰이 맞는 글자들을 찾는 함수. 견본에 맞는 것이 없으면 `UNSAMPLED`의 비트만 켠다. */
function charFinder(pattern: string, flags: string): (token: string) => bigint {
	const samples = samplesOf(pattern);
	return (token) => {
		const regex = new RegExp(`^(?:${token})$`, flags.replace(/[gy]/g, ""));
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
