import { describe, expect, it } from "vitest";
import {
	type CodeRule,
	MAX_RULE_CODE_CHARS,
	MAX_RULE_MATCHES,
	MAX_RULE_PATTERN_CHARS,
	ruleRanges,
	ruleRegex,
} from "./index";

const find = (pattern: string, flags = ""): CodeRule => ({ scope: "document", name: "bold", pattern, flags });
const TWO_LINES = "foo bar\nfoo bar";

/** 서로 다른 유니코드 속성 여섯. */
const MANY = "\\p{Lt}|\\p{Lm}|\\p{Lo}|\\p{Nd}|\\p{Nl}|\\p{No}";

describe("정규식 규칙", () => {
	it("BLK-CRL-1 문서 전체 규칙과 한 줄 규칙이 일치하는 모든 글자 위치를 돌려준다", () => {
		// BLK-CRL-1.1
		expect(ruleRanges(find("foo"), TWO_LINES)).toEqual([
			{ from: 0, to: 3 },
			{ from: 8, to: 11 },
		]);
		const inLine = (line?: number, pattern = "bar") => ruleRanges({ ...find(pattern), scope: "line", line }, TWO_LINES);
		// BLK-CRL-1.2
		expect(inLine(1)).toEqual([{ from: 12, to: 15 }]);
		// BLK-CRL-1.2
		expect([inLine(0), inLine(0, "$|bar\\nfoo"), inLine(2), inLine(9, "undefined"), inLine()]).toEqual([
			[{ from: 4, to: 7 }],
			[],
			[],
			[],
			[],
		]);
		// BLK-CRL-1.1
		expect([ruleRegex(find("a", "i"))?.flags, ruleRegex(find("a", "gi"))?.flags]).toEqual(["gi", "gi"]);
		const safe: [pattern: string, code: string, to: number, flags?: string][] = [
			["(?:ab)+", "ababc", 4],
			["(a+)?b", "aab", 3],
			["(a+){1}b", "aab", 3],
			["(?<name>a)+", "aa", 2],
			["(a|b)c", "bc", 2],
			["\\(a+\\)+", "(aa))", 5],
			["[(a+)+]+", "(a+)", 4],
			["[\\](a+)+]+", "](a+", 4],
			["(?=a)a+", "aa", 2],
			["(?<!b)(a)+", "aa", 2],
			["(a{x})+", "a{x}a{x}", 8],
			["a+b*", "aab", 3],
			["\\d{2,}", "123", 3],
			["k<\\w>", "k<a>", 4],
			["((a)b)+", "abab", 4],
			["([\\ +]x)+", " x+x", 4],
			["(\\ba,)+", "a,a,", 4],
			["(a\\+)+", "a+a+", 4],
			["[\\1]a", "\u0001a", 2],
			["a\\\n", "a\n", 2],
			["_?\\w+", "_a", 2],
			["a{1,3}b", "aab", 3],
			["a+ a+", "a a", 3],
			["b+a+?b+", "bab", 3],
			["a+b+c|[ab]+c[ab]+d", "aabc", 4],
			["\\p{Lu}+\\d+", "A1", 2, "u"],
			["\\p{Script=Greek}+\\d+", "αβ12", 4, "u"],
			["\\p{Lu}+\\p{Ll}+", "Ab", 2, "u"],
			[`\\p{Lu}+\\p{Ll}+(?:${MANY})?`, "Ab1", 3, "u"],
			["\\p{Lu}\\p{Ll}\\p{Lt}?\\p{Lm}?\\p{Lo}?\\p{Nd}?\\p{Nl}?\\p{No}?\\p{Pc}?\\w+\\s+", "Aba ", 4, "u"],
			["\\p{L}+\\s+\\p{L}+", "é 글", 3, "u"],
			["[가-힣]+\\s+[α-ω]+", "글 β", 3],
			["[가-힣]+[α-ω]+", "글β", 2],
			["[\\u0400-\\u0410]+[\\u0420-\\u0430]+", "АР", 2],
			["[\\u{10000}-\\u{10ffff}]+a+", "😀a", 3, "u"],
			["\\p{Pf}+\\p{L}+", "”a", 2, "u"],
			["\\cj+j+", "\nj", 2],
			["\\x61+1+", "a11", 3],
			["\\u{2192}+\\u{2193}+", "→↓", 2, "u"],
			["use\\w+", "useState", 8],
			["const\\s+\\w+\\s*=", "const a =", 9],
			["foo\\s+bar", "foo  bar", 8],
			["https?://\\S+", "http://a.b", 10],
			["a+b+", "aab", 3],
			["[0-9]+", "123", 3],
			["\\d+(?:\\.\\d+)?", "1.25", 4],
			["a+?b+?", "aab", 3],
			["a+[^a]+", "aab", 3],
			["a{2}a{2}a+", "aaaaaa", 6],
			["(?:a+|b)c", "aac", 3],
			["(?:a+|a+b)", "aa", 2],
			["(?=a+)a+", "aa", 2],
			["(?:a:)+a+", "a:a:aa", 6],
			["\\u0061+\\u{2}b+", "aauubb", 6],
			["가+나+", "가나", 2],
			["a+A+", "aA", 2],
			["a+\\^a+", "a^a", 3],
			["\\w+\\u2192\\w+", "a→b", 3],
		];
		// BLK-CRL-1.1
		for (const [pattern, code, to, flags] of safe)
			expect(ruleRanges(find(pattern, flags), code)).toEqual([{ from: 0, to }]);
		// BLK-CRL-1.1
		expect(ruleRegex(find("a".repeat(MAX_RULE_PATTERN_CHARS)))).not.toBeNull();
	});

	it("BLK-CRL-2 비어 있거나 길이 상한을 넘거나 문법이 틀린 패턴과 허용 외 플래그는 거절한다", () => {
		const refused = [
			find(""),
			find("a".repeat(MAX_RULE_PATTERN_CHARS + 1)),
			find("("),
			find("a", "z"),
			find("a", "v"),
			find("a", "gz"),
			find("a", "zg"),
			find("a", "gg"),
		];
		// BLK-CRL-2.1
		expect(refused.map(ruleRegex)).toEqual(refused.map(() => null));
		// BLK-CRL-2.2
		expect(refused.map((rule) => ruleRanges(rule, "abc"))).toEqual(refused.map(() => []));
	});

	it("BLK-CRL-3 빈 문자열에 일치하거나 역참조·중첩·인접 반복 수량자가 들어 있는 위험한 패턴은 거절한다", () => {
		const refused = [
			"a*",
			"^",
			"(\\w+)\\1",
			"(a)b\\9",
			"(?<n>a)\\k<n>",
			"(a+)+b",
			"(a*)*b",
			"(.+)*b",
			"(a|aa)+b",
			"(a?b)+c",
			"(\\(?a)+b",
			"((a+)b)+c",
			"(?:(?:a|b)c)+d",
			"(a+){2}b",
			"(a+){2,}b",
			"(a+){10}b",
			"(a+){1,3}b",
			"(a{2,3})+b",
			"((?=a)a)+b",
			"((?!b)a)+b",
			"((?<=b)a)+b",
			"((?<!b)a)+b",
			"(?<n>a+)+b",
			"([)]+)+b",
			"(\\)+)+b",
			"x(a+)+b",
			"(a)(b+)+c",
			"a*a*a*b",
			"a+a+b",
			"\\w+\\w+!",
			".*.*b",
			".*foo.*bar",
			"[a-z]+[a-z]+",
			"a+b?a+c",
			"a+b*a+c",
			"a+a+?b",
			"a+?a+b",
			"a{2,}a{1,3}b",
			"a+ba+|a+aa+",
			"a+(?:b|a)a+",
			"a+(?:b|a+)c",
			"(a+)(a+)b",
			"(a+|b)a+c",
			"a+(?:ba)?a+c",
			"a+\\ba+",
			"a+$a+",
			"a+(?=b)a+",
			"(?=a+a+b)a",
			"(?:ab)+(?:ba)+",
			"a+a{2}a+",
			"[^b]+[^c]+d",
			"[가-힣]+나+",
			"\\uac00+\\uac00+",
			"→+\\W+a",
			"\\d+\\w+;",
			"(a+)?a+b",
			"\\x61+\\x61+b",
			"\\cj+\\cj+b",
			"[a\\xe8]+[b\\xe8]+c",
			"\\s+[^\\x00-\\x7f]+b",
			"[가-힣]+[^가힣]+b",
			"[😀]+[😀]+b",
			"[\\u0400-\\u0450]+[\\u0420-\\u04ff]+!",
			"[^αω]+[α-ω]+!",
			"[^가]+[^나]+!",
			"\\s+[\\u1fff-\\u2100]+!",
			"[a😀]+[b😀]+c",
		].map((pattern) => find(pattern));
		refused.push(
			find("a+A+b", "i"),
			find(".+\\n+b", "s"),
			find("\\p{L}+가+b", "u"),
			find("k+\\p{Lu}+!", "iu"),
			find("😀+\\u{1f600}+b", "u"),
		);
		refused.push(
			...[
				"\\p{Ll}+[^\\x00-\\x7f]+b",
				"\\p{Script=Greek}+\\p{L}+b",
				"[a\\p{Script=Greek}]+[b\\p{Script=Greek}]+!",
				"\\p{Script=Greek}+\\p{Script=Greek}+!",
				"\\p{Pf}+\\p{Pf}+!",
				"\\p{Pf}+[^a]+!",
				"\\P{L}+[α-ω!]+b",
				"\\p{Unified_Ideograph}+[\\u{2fffe}-\\u{30005}]+!",
				"\\p{Unified_Ideograph}+[\\u{2ff00}-\\u{3134f}]+!",
				"[a\\p{L}]+\\p{Unified_Ideograph}[\\u{2ff00}-\\u{3134f}]+!",
				"[\\u{2ff00}-\\u{3134f}]+\\p{Unified_Ideograph}[^\\u{2ff00}\\u{3134f}]+!",
				"\\p{Co}+\\p{Co}+!",
				"\\p{Cs}+\\p{Cs}+!",
				"\\p{Cs}+[^a]+!",
				`\\p{Lu}+[a-z]+(?:${MANY}|\\p{Pc}|\\p{Pd})?`,
				"\\p{Noncharacter_Code_Point}+[\\u{4fff0}-\\u{50010}]+!",
				"\\p{Noncharacter_Code_Point}+[\\u{efff0}-\\u{f0010}]+!",
				"\\p{Noncharacter_Code_Point}+[\\u{ffff0}-\\u{100010}]+!",
				"\\p{Variation_Selector}+[\\u{e00f0}-\\u{e01f0}]+!",
				"[\\u2000-\\u2010]+[^\\s\\u2010]+!",
				`\\p{Lu}+\\p{Ll}+(?:${MANY}|\\p{Pc})?`,
			].map((pattern) => find(pattern, "u")),
		);
		// BLK-CRL-3.1
		expect(refused.filter((rule) => ruleRegex(rule) !== null)).toEqual([]);
		// BLK-CRL-3.2
		expect(refused.map((rule) => ruleRanges(rule, `${"a".repeat(28)}!`))).toEqual(refused.map(() => []));
	});

	it("BLK-CRL-4 길이 0으로 일치하는 전방탐색과 유니코드 서로게이트 쌍 앞에서도 멈추지 않고 안전하게 끝난다", () => {
		const empty = [find("(?=a)"), find("(?=😀)", "u"), find("(?=.)", "u")];
		// BLK-CRL-4.1
		expect(empty.map((rule) => ruleRanges(rule, "😀a"))).toEqual([[], [], []]);
		// BLK-CRL-4.1
		expect(ruleRanges(find("(?=b)|a"), "bab")).toEqual([{ from: 1, to: 2 }]);
		// BLK-CRL-4.1
		expect(ruleRanges(find("(?=😀)|a", "u"), "😀a")).toEqual([{ from: 2, to: 3 }]);
		// BLK-CRL-4.1
		expect(ruleRanges(find("(?=\uffff)|a"), "\uffffa")).toEqual([{ from: 1, to: 2 }]);
	});

	it("BLK-CRL-5 일치 개수가 상한을 넘으면 상한까지만 돌려주고 코드 길이가 상한을 넘으면 빈 목록을 돌려준다", () => {
		// BLK-CRL-5.1
		expect(ruleRanges(find("a"), "a ".repeat(600)).length).toBe(MAX_RULE_MATCHES);
		// BLK-CRL-5.2
		expect([1, 0].map((over) => ruleRanges(find("a"), "a".padEnd(MAX_RULE_CODE_CHARS + over)).length)).toEqual([0, 1]);
	});
});
