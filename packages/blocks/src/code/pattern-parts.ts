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

/** 글자 종류마다의 견본. 아스키 전부와 그 밖의 글자 몇이다. */
const SAMPLES = [...Array.from({ length: 128 }, (_, code) => String.fromCharCode(code)), "\u00a0", "é", "글"];

/** 괄호와 수량자, 이스케이프, `[…]`를 통째로 한 토큰으로 나눈다. */
export const tokensOf = (pattern: string): string[] => pattern.match(TOKEN) ?? [];

/** 두 조각이 같은 글자에 맞는지 견줄 글자들. 정규식에 적은 글자를 견본에 더한다. */
function samplesOf(pattern: string): string[] {
	const escaped = [...pattern.matchAll(ESCAPED_CHAR)].map(([, ...codes]) =>
		String.fromCodePoint(Number.parseInt(codes.join(""), 16)),
	);
	return [...new Set([...SAMPLES, ...pattern, ...pattern.split(""), ...escaped])];
}

/** 토큰이 맞는 글자들을 찾는 함수. 견본에 없는 글자만 맞으면 무엇이든 맞는다고 본다. */
function charFinder(pattern: string, flags: string): (token: string) => bigint {
	const samples = samplesOf(pattern);
	const every = (1n << BigInt(samples.length)) - 1n;
	return (token) => {
		const regex = new RegExp(`^(?:${token})$`, flags.replace(/[gy]/g, ""));
		return samples.reduce((bits, char, at) => (regex.test(char) ? bits | (1n << BigInt(at)) : bits), 0n) || every;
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
