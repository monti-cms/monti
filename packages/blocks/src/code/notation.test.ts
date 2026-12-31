import { describe, expect, it } from "vitest";
import { block, text } from "../__test__/docs";
import { commentSyntax, contentOf, readFence, readMeta, resolveCodeBlock, writeFence, writeMeta } from "./index";

const ts = (...lines: string[]) => readFence({ lang: "ts", value: lines.join("\n") });
const codeIn = ({ content }: ReturnType<typeof readFence>) =>
	content.map((part) => (part.type === "text" ? part.text : "")).join("");
/** 지시자로 읽지 않고 코드로 남긴 줄인지. */
const staysCode = (line: string) => {
	const { attrs, content } = ts(line, "a");
	return (
		content.length === 1 && codeIn({ attrs, content }) === `${line}\na` && Object.keys(attrs).join() === "language"
	);
};
/** 적은 펜스를 다시 읽은 블록. */
const reread = (source: Parameters<typeof writeFence>[0]) => readFence(writeFence(source));

describe("펜스 읽기", () => {
	it("BLK-CNT-1 Shiki 표기와 메타 옵션을 줄 효과·규칙·파일명·줄 번호 설정으로 읽는다", () => {
		const { attrs, content } = readFence({
			lang: "ts",
			meta: 'title="src/\\"a\\"\\\\b.ts" showLineNumbers {1,3}',
			value: [
				"const a = 1; // [!code ++]",
				"\tb();  //[!code --]  ",
				"// [!code highlight:2]",
				"c();",
				"d(); // [!code focus] [!code hl]",
				"e(); // 설명 // [!code warning]",
				"  // [!code error:9]",
				"  // [!code word:useState]",
				"f(); // [!code word:a.b:c]",
			].join("\n"),
		});
		// BLK-CNT-1.1
		expect([attrs.language, attrs.title, attrs.lineNumbers, attrs.meta]).toEqual([
			"ts",
			'src/"a"\\b.ts',
			true,
			"{1,3}",
		]);
		// BLK-CNT-1.2
		expect(attrs.lines).toEqual([
			{ name: "plus", start: 0, end: 1 },
			{ name: "minus", start: 1, end: 2 },
			{ name: "highlight", start: 2, end: 4 },
			{ name: "focus", start: 3, end: 4 },
			{ name: "highlight", start: 3, end: 4 },
			{ name: "warning", start: 4, end: 5 },
			{ name: "error", start: 5, end: 6 },
		]);
		// BLK-CNT-1.2
		expect(attrs.rules).toEqual([
			{ scope: "document", name: "bold", pattern: "useState", flags: "g" },
			{ scope: "document", name: "bold", pattern: "a\\.b:c", flags: "g" },
		]);
		// BLK-CNT-1.2
		expect(content).toEqual([text("const a = 1;\n\tb();\nc();\nd();\ne(); // 설명\nf();")]);
		// BLK-CNT-1.2
		expect(
			[
				"a(); // [!code ??]",
				"a(); // [!code ++:0]",
				"a(); // [!code ++:x]",
				"a(); // [!code ++] [!code ??]",
				"a(); // [!code toString]",
				"a(); // [!code word:]",
				"a(); [!code ++]",
				"a(); // [!code ++] b",
				"a(); # [!code ++]",
				"a(); // [!code x:++]",
			].filter((line) => !staysCode(line)),
		).toEqual([]);
		// BLK-CNT-1.2
		expect(ts("a(); // [!code ++:12]", ..."bcdefghijklmn").attrs.lines).toEqual([{ name: "plus", start: 0, end: 12 }]);
		// BLK-CNT-1.2
		expect(ts("a(); // [!code ++]", "// [!code ++]")).toEqual({
			attrs: { language: "ts", lines: [{ name: "plus", start: 0, end: 1 }] },
			content: [text("a();")],
		});
		const metas: [meta: string | null | undefined, ReturnType<typeof readMeta>][] = [
			[undefined, {}],
			[null, {}],
			["title='a \\n b' wrap", { title: "a \\n b", meta: "wrap" }],
			['title="a\\x" lnum', { title: "a\\x", lineNumbers: true }],
			['title="앞" title="뒤"', { title: "뒤" }],
			['title=""', {}],
			["lnum ", { lineNumbers: true }],
			['title=a.ts subtitle="a  lnum" title="b"c', { meta: 'title=a.ts subtitle="a  lnum" title="b"c' }],
			["wrap  {1, 3} showLineNumbers  x'", { lineNumbers: true, meta: "wrap  {1, 3}  x'" }],
			["lnumx xlnum showLineNumbers=no", { meta: "lnumx xlnum showLineNumbers=no" }],
		];
		// BLK-CNT-1.1
		expect(metas.map(([meta]) => readMeta(meta))).toEqual(metas.map(([, read]) => read));
	});

	it("BLK-CNT-2 언어별 주석 구문으로 적은 Monti 주석과 옛 별칭·접기 쌍·줄 번호 단축 표기를 읽는다", () => {
		const python = readFence({
			lang: "python",
			value: [
				'# @document Tooltip {re:/use\\w+/g} content="hook"',
				"# @line collapse {0-1} open",
				"# @char strong {4-10}",
				"def useThing():",
				"    pass",
				"// @line minus {0-0}",
				"    # @char fold {re:/a\\/[/]b/} open",
				"x",
			].join("\n"),
		});
		// BLK-CNT-2.1
		expect(python.attrs).toEqual({
			language: "python",
			lines: [
				{ name: "collapse", start: 0, end: 2, attrs: { open: true } },
				{ name: "minus", start: 2, end: 3 },
			],
			rules: [
				{ scope: "document", name: "codeTip", pattern: "use\\w+", flags: "g", attrs: { text: "hook" } },
				{ scope: "line", line: 2, name: "codeFold", pattern: "a/[/]b", flags: "", attrs: { open: true } },
			],
		});
		// BLK-CNT-2.1
		expect(python.content).toEqual([text("def "), text("useThi", { type: "bold" }), text("ng():\n    pass\nx")]);
		const aliases = ["strong", "em", "del", "u", "fold", "tooltip", "Tooltip", "bold"];
		// BLK-CNT-2.1
		expect(
			ts(...aliases.map((name) => `// @document ${name} {re:/a/}`), "a").attrs.rules?.map(({ name }) => name),
		).toEqual(["bold", "italic", "strike", "underline", "codeFold", "codeTip", "codeTip", "bold"]);

		const paired = ts(
			"// @line collapse",
			"a",
			"// @line collapse open",
			"b",
			"// @line plus",
			"c",
			"// @line collapse end",
			'// @line anchor id="c1"',
			"d",
			"// @line collapse end",
			"// @line collapse end",
			"// @line collapse",
			"e",
		);
		// BLK-CNT-2.2
		expect(paired.attrs.lines).toEqual([
			{ name: "collapse", start: 0, end: 4 },
			{ name: "collapse", start: 1, end: 3, attrs: { open: true } },
			{ name: "plus", start: 2, end: 3 },
			{ name: "anchor", start: 3, end: 4, attrs: { id: "c1" } },
		]);
		// BLK-CNT-2.2
		expect(paired.content).toEqual([text("a\nb\nc\nd\ne")]);
		// BLK-CNT-2.2
		expect(["lnum", "lnum=false", "lnum showLineNumbers=false", "lnum=false showLineNumbers"].map(readMeta)).toEqual([
			{ lineNumbers: true },
			{},
			{},
			{ lineNumbers: true },
		]);
		// BLK-CNT-2.2
		expect(
			[
				"// @line numbers are off",
				"// @line plus are",
				"// @line plus open=yes",
				"// @line Bad",
				"// @line plus {a-b}",
				"// @line anchor",
				"// @line anchor {0-0}",
				"// @line collapse {re:/a/}",
				"// @char link {0-1}",
				"// @char bold",
				"// @char bold {0-1} !",
				"// @char bold {re:/a/} !",
				"// @char bold {re:/(/}",
				"// @document bold {0-1}",
				"// @document link {re:/a/}",
				"// @document bold {re:/a*/}",
				"// @block plus",
				"a // @line plus",
				"# @line plus",
				"// line plus",
				"// 예: @line plus",
				"// @line highlight end",
				"// @line plus 참고 {0-1}",
				"// @char bold 참고 {0-1}",
				"// @document bold 참고 {re:/a/}",
			].filter((line) => !staysCode(line)),
		).toEqual([]);
		const ignored = [
			"// @line plus {1-0}",
			"// @line plus {5-9}",
			"// @char bold {1-1}",
			"// @char bold {2-1}",
			"// @char bold {8-9}",
			"// @line collapse",
			"// @line collapse end",
		];
		// BLK-CNT-2.2
		expect(ignored.map((line) => ts(line, "a"))).toEqual(
			ignored.map(() => ({ attrs: { language: "ts" }, content: [text("a")] })),
		);
		// BLK-CNT-2.2
		expect(
			ts('// @line  plus {0-0} open  wide id="p1" text="x"', '// @char codeTip {0-9} id="x" text="b\\n" open', "a"),
		).toEqual({
			attrs: { language: "ts", lines: [{ name: "plus", start: 0, end: 1, attrs: { open: true, id: "p1" } }] },
			content: [text("a", { type: "codeTip", open: true, text: "b\n" })],
		});
		const comments = ["python", "SQL", "html", "mdx", "css", "clj", "tex", "mermaid", "ts", "constructor", undefined];
		// BLK-CNT-2.1
		expect(comments.map(commentSyntax).map(({ prefix, postfix }) => `${prefix}${postfix}`)).toEqual([
			"#",
			"--",
			"<!---->",
			"{/**/}",
			"/**/",
			";",
			"%",
			"%%",
			"//",
			"//",
			"//",
		]);
		// BLK-CNT-2.1
		expect(
			[
				["html", "<!-- @line plus -->", "<a> <!-- [!code --] -->"],
				["css", "/* @line plus */", "a {} /* [!code --] */"],
			].map(([lang, ...value]) => readFence({ lang, value: value.join("\n") }).attrs.lines?.map(({ name }) => name)),
		).toEqual([
			["plus", "minus"],
			["plus", "minus"],
		]);
	});
});

describe("펜스 왕복", () => {
	it("BLK-CNT-3 일반 코드 블록을 펜스로 쓰고 다시 읽으면 속성과 규칙 순서·글자 마크가 그대로 복원된다", () => {
		const [bold, fold, tip] = [
			{ type: "bold" },
			{ type: "codeFold", open: true },
			{ type: "codeTip", text: '설명 "하나"\n둘 */ -->' },
		];
		const rule = { scope: "document", name: "bold", pattern: "a", flags: "g" } as const;
		const attrs = (language: string) => ({
			language,
			title: 'src/"a"\\b.ts',
			lineNumbers: true as const,
			meta: "{1,3} wrap",
			lines: [
				{ name: "highlight", start: 0, end: 1 },
				{ name: "collapse", start: 0, end: 3, attrs: { open: true as const } },
				{ name: "plus", start: 0, end: 2 },
				{ name: "minus", start: 0, end: 1 },
				{ name: "anchor", start: 1, end: 2, attrs: { id: "c 1" } },
				{ name: "note", start: 1, end: 2 },
				{ name: "error", start: 2, end: 3 },
				{ name: "focus", start: 3, end: 4 },
				{ name: "warning", start: 4, end: 5 },
			],
			rules: [
				{ ...rule, pattern: "a/b[/]\\\\", flags: "gi" },
				{ ...rule, name: "codeTip" as const, attrs: { text: "규칙" } },
				{ ...rule, scope: "line" as const, line: 1, name: "codeFold" as const, attrs: { open: true as const } },
				{ ...rule, scope: "line" as const, line: 4 },
			],
		});
		const content = [
			text("const "),
			text("a", bold),
			text(" = ", tip, bold),
			text("1", bold, fold),
			text(";\n\t"),
			text("b();\n  \n끝 ", fold),
			text("\n", bold),
			text("c"),
			text("d", tip),
		];
		for (const language of ["ts", "python", "html", "css"]) {
			const read = reread({ attrs: attrs(language), content });
			// BLK-CNT-3.1
			expect(read.attrs).toEqual(attrs(language));
			// BLK-CNT-3.2
			expect(read.content).toEqual(content);
		}
		// BLK-CNT-3.1
		expect(
			writeFence({ attrs: attrs("ts"), content })
				.value.split("\n")
				.slice(0, 5),
		).toEqual([
			"// @document bold {re:/a\\/b[\\/]\\\\/gi}",
			'// @document codeTip {re:/a/g} text="규칙"',
			"// @line highlight {0-0}",
			"// @line collapse {0-2} open",
			"// @char bold {6-7}",
		]);
		// BLK-CNT-3.1
		expect(
			writeFence({ attrs: { language: "ts", lines: attrs("ts").lines.slice(2, 4) }, content: [text("a\nb")] }),
		).toEqual({
			lang: "ts",
			meta: "",
			value: "a // [!code ++:2] [!code --]\nb",
		});
		// BLK-CNT-3.1
		expect(reread({ attrs: { rules: [{ ...rule, pattern: "a\\/b\nc\\\n" }] } }).attrs.rules).toEqual([
			{ ...rule, pattern: "a/b\\nc\\n" },
		]);
		// 넷째 줄은 비었고, 셋째와 다섯째 줄은 들여 썼다. 문서 규칙에 남은 줄 번호는 뜻이 없다.
		const sparse = {
			lines: [
				{ name: "plus", start: 1, end: 2 },
				{ name: "minus", start: 1, end: 3, attrs: { id: "m1" } },
				{ name: "focus", start: 3, end: 4 },
			],
			rules: [{ ...rule, pattern: "[ab/]", line: 1 }],
		};
		const spread = {
			attrs: sparse,
			content: [text("a\n"), text("b\n", bold), text("\tc\n\n\t"), text("d", bold), text("\ne")],
		};
		// BLK-CNT-3.1
		expect(writeFence(spread).value.split("\n")).toEqual([
			"// @document bold {re:/[ab\\/]/g}",
			"a",
			"// @line plus {0-0}",
			'// @line minus {0-1} id="m1"',
			"// @char bold {0-2}",
			"b",
			"\tc",
			"// @line focus {0-0}",
			"",
			"\t// @char bold {1-2}",
			"\td",
			"e",
		]);
		// BLK-CNT-3.1
		expect(reread(spread).attrs).toEqual({ lines: sparse.lines, rules: [{ ...rule, pattern: "[ab/]" }] });
		// BLK-CNT-3.1
		expect(writeFence({ attrs: { lines: sparse.lines.slice(0, 1) }, content: [text("a\nb\nc\nd")] }).value).toBe(
			"a\nb // [!code ++]\nc\nd",
		);
		const inLine = (line: number, pattern: string) => ({ ...rule, scope: "line" as const, line, pattern });
		const mixed = [
			{ ...rule, pattern: "/" },
			inLine(0, "a/b"),
			{ ...rule, pattern: "[\\\\/]" },
			inLine(0, "c"),
			inLine(2, "d"),
			{ ...rule, pattern: "e" },
		];
		// BLK-CNT-3.1
		expect(reread({ attrs: { rules: mixed }, content: [text("a/b\nc\nd")] }).attrs.rules).toEqual(mixed);
		// BLK-CNT-3.1
		expect(
			reread({ attrs: { rules: [inLine(9, "x"), { ...rule, scope: "line" }, rule] }, content: [text("a\nb")] }).attrs
				.rules,
		).toEqual([rule]);
		// BLK-CNT-3.1
		expect(readFence({ value: "a\n// @char bold {re:/a/g}\n// @document bold {re:/a/g}" }).attrs.rules).toEqual([rule]);
		// BLK-CNT-3.1
		expect(readFence({ lang: "ts", value: "// @document bold {re:/[\\\\/]\\/x/g}" }).attrs.rules).toEqual([
			{ ...rule, pattern: "[\\\\/]/x" },
		]);
		// BLK-CNT-3.2
		expect(
			writeFence({ content: [text("ab", bold), text("cd", bold, { type: "codeFold", open: undefined })] }).value,
		).toBe("// @char bold {0-4}\n// @char codeFold {2-4}\nabcd");
		// BLK-CNT-3.1
		expect([writeMeta({}), writeMeta({ title: "a", meta: "b" }), writeFence({})]).toEqual([
			"",
			'title="a" b',
			{ lang: "", meta: "", value: "" },
		]);
		// BLK-CNT-3.2
		expect(
			reread({ content: [text("a", bold), { type: "hardBreak" }, { type: "footnoteRef", id: "f1" }, text("b", bold)] })
				.content,
		).toEqual([text("a", bold), text("\n"), text("b", bold)]);
		// BLK-CNT-3.2
		expect(
			contentOf("abcd", [
				{ name: "bold", from: -1, to: 2 },
				{ name: "codeTip", from: 1, to: 9, attrs: { text: "설명" } },
				{ name: "italic", from: 3, to: 4 },
				{ name: "strike", from: -3, to: -1 },
			]),
		).toEqual([
			text("a", bold),
			text("b", bold, { type: "codeTip", text: "설명" }),
			text("c", { type: "codeTip", text: "설명" }),
			text("d", { type: "codeTip", text: "설명" }, { type: "italic" }),
		]);
	});

	it("BLK-CNT-4 언어가 없는 메타 우선 펜스도 파일명과 규칙이 손실 없이 왕복된다", () => {
		const rules = [{ scope: "document" as const, name: "bold" as const, pattern: "a", flags: "g" }];
		const { lang, meta, value } = writeFence({
			attrs: { title: "a.txt", meta: "wrap", rules },
			content: [text("a b")],
		});
		const [first, ...rest] = meta.split(" ");
		// BLK-CNT-4.1
		expect([lang, readFence({ lang: first, meta: rest.join(" "), value })]).toEqual([
			"",
			{ attrs: { title: "a.txt", meta: "wrap", rules }, content: [text("a b")] },
		]);
		// BLK-CNT-4.1
		expect(
			["showLineNumbers", "lnum", "{1,3}", "lnumx", "xlnum", ""].map(
				(first) => readFence({ lang: first, value: "" }).attrs,
			),
		).toEqual([
			{ lineNumbers: true },
			{ lineNumbers: true },
			{ meta: "{1,3}" },
			{ language: "lnumx" },
			{ language: "xlnum" },
			{},
		]);
	});
});

describe("코드 블록 풀이", () => {
	const PLUS = "a(); // [!code ++]";
	const resolve = (attrs?: Record<string, unknown>, ...content: ReturnType<typeof text>[]) =>
		resolveCodeBlock(block("codeBlock", attrs, { content }));

	it("BLK-CNT-5 코드 블록에 명시한 파일명과 줄 번호 설정은 메타 문자열보다 우선한다", () => {
		const meta = 'title="from-meta.ts" showLineNumbers wrap';
		const resolved = resolve({ language: "ts", title: "override.ts", lineNumbers: false, meta }, text(PLUS));
		// BLK-CNT-5.1
		expect([resolved.title, resolved.lineNumbers, resolved.meta]).toEqual(["override.ts", false, "wrap"]);
		// BLK-CNT-5.2
		expect([resolved.code, resolved.lines]).toEqual(["a();", [{ name: "plus", start: 0, end: 1 }]]);
		const numbers: [Record<string, unknown>, boolean][] = [
			[{ meta }, true],
			[{ meta, showLineNumbers: false }, false],
			[{ meta, lnum: false }, false],
			[{ lnum: true }, true],
			[{ showLineNumbers: false, lnum: true }, false],
			[{ lineNumbers: true, showLineNumbers: false }, true],
			[{ lineNumbers: "아님", lnum: true }, true],
			[{}, false],
		];
		// BLK-CNT-5.1
		expect(numbers.map(([attrs]) => resolve(attrs).lineNumbers)).toEqual(numbers.map(([, shown]) => shown));
		// BLK-CNT-5.1
		expect([{ meta }, { meta, title: "" }, { meta, title: 1 }].map((attrs) => resolve(attrs).title)).toEqual([
			"from-meta.ts",
			undefined,
			"from-meta.ts",
		]);
		// BLK-CNT-5.1
		expect([resolve(), resolveCodeBlock({})]).toEqual(
			[1, 2].map(() => ({ code: "", lineNumbers: false, lines: [], rules: [], content: [] })),
		);
	});

	it("BLK-CNT-6 이미 구조화된 줄 효과나 마크가 있는 코드 블록은 본문 안의 리터럴 Shiki 주석을 지시자로 바꾸지 않는다", () => {
		const literal = "const a = 1; // [!code ++]";
		const lines = [{ name: "highlight", start: 0, end: 1 }];
		const codes = [
			resolve({ language: "ts", lines }, text(literal)),
			resolve({ language: "ts", rules: [] }, text(literal)),
			resolve({ language: "ts" }, text("const "), text(literal.slice(6), { type: "bold" })),
		];
		// BLK-CNT-6.1
		expect(codes.map(({ code }) => code)).toEqual([literal, literal, literal]);
		// BLK-CNT-6.1
		expect(codes[0]).toEqual({
			code: literal,
			language: "ts",
			lineNumbers: false,
			lines,
			rules: [],
			content: [text(literal)],
		});
		// BLK-CNT-6.1
		expect(resolve({ language: "ts" }, text(literal, { type: "link" })).code).toBe("const a = 1;");
		const rule = { scope: "document", name: "bold", pattern: "a", flags: "" };
		const collapse = (start: number, end: number) => ({ name: "collapse", start, end });
		const messy = {
			language: 'title="a.txt"',
			meta: "lnum",
			lines: [
				...lines,
				{ name: "plus", start: 0, end: 9 },
				{ name: "plus", start: 2, end: 9 },
				1,
				collapse(0, 2),
				collapse(0, 1),
			],
			rules: [rule, { ...rule, pattern: "(" }, null],
		};
		// BLK-CNT-6.1
		expect(resolve(messy, text(`${literal}\n`))).toEqual({
			code: `${literal}\n`,
			title: "a.txt",
			lineNumbers: true,
			lines: [...lines, { name: "plus", start: 0, end: 2 }, collapse(0, 2)],
			rules: [rule],
			content: [text(`${literal}\n`)],
		});
		// BLK-CNT-6.1
		expect(resolve({ lines: "줄", rules: {} }, text(literal)).code).toBe(literal);
	});
});
