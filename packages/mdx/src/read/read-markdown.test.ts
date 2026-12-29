import { type Block, type Doc, validateDoc } from "@monti-cms/core";
import { expect, it } from "vitest";
import {
	allBlocks,
	block,
	blocks,
	deepObject,
	FILE_ID,
	kept,
	MEDIA_ID,
	marks,
	meaningOf,
	paragraph,
	text,
} from "../__test__/docs.ts";
import { errorCodeOf } from "../__test__/errors.ts";
import { KEPT_HTML, readMarkdown } from "../index.ts";

const FENCE = "```";

const STANDARD = `# 제목 하나

## 제목 둘

### 제목 셋

**굵게** *기울임* <u>밑줄</u> ~~취소선~~ \`코드\` 위<sup>첨자</sup> 아래<sub>첨자</sub> [링크](https://example.com/a)\\
다음 줄[^note]

- 하나
  - 하나의 하나
- 둘

3. 셋
4. 넷

- [x] 끝낸 일
  - [ ] 남은 일
- [ ] 다른 일

> 인용

---

${FENCE}ts title="a.ts"
const a = 1;
${FENCE}

${FENCE}mermaid
graph TD
${FENCE}

| 이름 | 값 |
| --- | --- |
| **굵은 칸** | 1 |

![미디어 그림](media:${MEDIA_ID})

[자료](media:${FILE_ID})

![바깥 그림](https://example.com/a.png "설명")

<File url="https://example.com/a.pdf" label="바깥 파일" />

::file{url="https://example.com/b.pdf" label="지시자 파일"}

[^note]: 각주 글
`;

const typed = (doc: Doc, ...types: string[]): Block[] => allBlocks(doc).filter(({ type }) => types.includes(type));

it("MDX-RD-1 표준 Markdown 문서를 내장 13종 블록과 8종 인라인 마크의 유효한 Monti 문서로 읽는다", () => {
	const { doc } = readMarkdown(STANDARD);
	const issues = validateDoc(doc);
	const ids = allBlocks(doc).map(({ id }) => id);
	// MDX-RD-1.1
	expect(issues).toEqual([]);
	// MDX-RD-1.1
	expect([new Set(ids).size, ids.every((id) => typeof id === "string" && id !== "")]).toEqual([ids.length, true]);
	// MDX-RD-1.2
	expect(
		meaningOf(typed(doc, "bulletList", "orderedList", "checklist").filter((list) => doc.blocks.includes(list))),
	).toEqual(
		meaningOf([
			block("bulletList", {
				children: [
					block("listItem", {
						children: [
							paragraph("하나"),
							block("bulletList", { children: [block("listItem", { children: [paragraph("하나의 하나")] })] }),
						],
					}),
					block("listItem", { children: [paragraph("둘")] }),
				],
			}),
			block("orderedList", {
				attrs: { start: 3 },
				children: [
					block("listItem", { children: [paragraph("셋")] }),
					block("listItem", { children: [paragraph("넷")] }),
				],
			}),
			block("checklist", {
				children: [
					block("listItem", {
						attrs: { checked: true },
						children: [
							paragraph("끝낸 일"),
							block("checklist", {
								children: [block("listItem", { attrs: { checked: false }, children: [paragraph("남은 일")] })],
							}),
						],
					}),
					block("listItem", { attrs: { checked: false }, children: [paragraph("다른 일")] }),
				],
			}),
		]),
	);
	// MDX-RD-1.3
	expect(typed(doc, "table").map(({ attrs }) => attrs)).toEqual([
		{
			header: true,
			rows: [
				[[text("이름")], [text("값")]],
				[[text("굵은 칸", { type: "bold" })], [text("1")]],
			],
		},
	]);
	const references = typed(doc, "paragraph")
		.flatMap(({ content }) => content ?? [])
		.filter(({ type }) => type === "footnoteRef");
	// MDX-RD-1.4
	expect(references).toEqual(typed(doc, "footnote").map(({ id }) => ({ type: "footnoteRef", id })));
	// MDX-RD-1.5
	expect(typed(doc, "image", "file", "codeBlock").map(({ type, attrs }) => ({ type, ...attrs }))).toEqual([
		{ type: "codeBlock", language: "ts", meta: 'title="a.ts"' },
		{ type: "codeBlock", language: "mermaid" },
		{ type: "image", mediaId: MEDIA_ID, alt: "미디어 그림" },
		{ type: "file", mediaId: FILE_ID, label: "자료" },
		{ type: "image", src: "https://example.com/a.png", alt: "바깥 그림", caption: "설명" },
		{ type: "file", url: "https://example.com/a.pdf", label: "바깥 파일" },
		{ type: "file", url: "https://example.com/b.pdf", label: "지시자 파일" },
	]);
	// MDX-RD-1.6
	expect(typed(doc, "paragraph")[0]?.content).toEqual([
		text("굵게", { type: "bold" }),
		text(" "),
		text("기울임", { type: "italic" }),
		text(" "),
		text("밑줄", { type: "underline" }),
		text(" "),
		text("취소선", { type: "strike" }),
		text(" "),
		text("코드", { type: "code" }),
		text(" 위"),
		text("첨자", { type: "sup" }),
		text(" 아래"),
		text("첨자", { type: "sub" }),
		text(" "),
		text("링크", { type: "link", href: "https://example.com/a" } as { type: string }),
		{ type: "hardBreak" },
		text("다음 줄"),
		{ type: "footnoteRef", id: "note" },
	]);
});

it("MDX-RD-2 문서 맨 앞의 YAML 프런트매터를 파싱해 본문과 분리해 돌려준다", () => {
	const yaml =
		'code: "001"\ncount: 1\nopen: true\nnone: null\ntags: [a, 2]\nseo:\n  title: 제목\n  deep: { on: false }';
	const withFrontmatter = readMarkdown(`---\n${yaml}\n---\n\n본문\n`);
	const without = readMarkdown("본문\n");
	// MDX-RD-2.1
	expect([withFrontmatter.frontmatter, meaningOf(withFrontmatter.doc.blocks)]).toEqual([
		{
			code: "001",
			count: 1,
			open: true,
			none: null,
			tags: ["a", 2],
			seo: { title: "제목", deep: { on: false } },
		},
		meaningOf([paragraph("본문")]),
	]);
	// MDX-RD-2.2
	expect(without.frontmatter).toEqual({});
});

const CUSTOM = `<Callout tone="warning" open count={2}>

<Color tone="red">강조</Color>

</Callout>

<CodeGroup>

묶음

</CodeGroup>

<Embed url="https://example.com" />

:::callout{tone="info"}
:color[보조]{tone="blue"}
:::

::embed{url="https://example.org"}
`;

const UNREADABLE = [
	"<Callout tone={getTone()}>동적</Callout>",
	"<Color tone={getTone()}>인라인동적</Color> 문단",
	"<Callout {...props}>스프레드</Callout>",
	"<Color {...props}>인라인스프레드</Color> 문단",
	'<Embed url="https://example.com">자식</Embed>',
	"<Tabs>\n\n<Tweet />\n\n</Tabs>",
];

it("MDX-RD-3 등록된 커스텀 블록과 커스텀 마크를 JSX와 지시자 양쪽 문법으로 모두 읽고, 동적 표현식·스프레드 속성·금지된 자식·허용 자식 제약 위반 JSX는 `KEPT`로 보존한다", () => {
	const { doc } = readMarkdown(`${CUSTOM}\n${UNREADABLE.join("\n\n")}\n`, { blocks, marks });
	const read = meaningOf(doc.blocks);
	const color = (value: string, tone: string) => paragraph(value, { type: "color", tone } as { type: string });
	// MDX-RD-3.1
	expect(read.slice(0, 3)).toEqual(
		meaningOf([
			block("callout", { attrs: { tone: "warning", open: true, count: 2 }, children: [color("강조", "red")] }),
			block("code-group", { children: [paragraph("묶음")] }),
			block("embed", { attrs: { url: "https://example.com" } }),
		]),
	);
	// MDX-RD-3.2
	expect(read.slice(3, 5)).toEqual(
		meaningOf([
			block("callout", { attrs: { tone: "info" }, children: [color("보조", "blue")] }),
			block("embed", { attrs: { url: "https://example.org" } }),
		]),
	);
	// MDX-RD-3.3
	expect(read.slice(5)).toEqual(meaningOf(UNREADABLE.map((raw) => kept(raw))));
	// MDX-RD-3.3
	expect(validateDoc(doc, { blocks, marks })).toEqual([]);
	const onlyParagraphs = [...blocks, { type: "listItem", holds: "blocks" as const, children: ["paragraph"] }];
	const flat = "- 하나\n- 둘";
	const nestedList = "- 하나\n  - 하나의 하나\n- 둘";
	const lists = readMarkdown(`${flat}\n\n글\n\n${nestedList}\n\n> ${nestedList.replace(/\n/g, "\n> ")}\n`, {
		blocks: onlyParagraphs,
	}).doc;
	// MDX-RD-3.3
	expect(meaningOf(lists.blocks)).toEqual(
		meaningOf([
			block("bulletList", {
				children: ["하나", "둘"].map((line) => block("listItem", { children: [paragraph(line)] })),
			}),
			paragraph("글"),
			kept(nestedList),
			block("quote", { children: [kept(nestedList)] }),
		]),
	);
	// MDX-RD-3.3
	expect(validateDoc(lists, { blocks: onlyParagraphs })).toEqual([]);
});

const RAW_HTML = '<div class="raw">원시</div>';

const UNKNOWN = [
	'<Tweet id="42" />',
	'<File id="1" />',
	'<File url="https://example.com/a">자식</File>',
	"{count + 1}",
	'import Chart from "./chart"',
	':::unknown{a="1"}\n내용\n:::',
];

it("MDX-RD-4 등록되지 않은 MDX 컴포넌트, 내장 형식에 맞지 않는 `<File />`, 표현식, ESM 문, 미등록 지시자는 `KEPT`로, 원시 HTML 블록은 `KEPT_HTML`로 원문을 보존한다", () => {
	const inMdx = readMarkdown([...UNKNOWN, RAW_HTML].join("\n\n"));
	const inMarkdown = readMarkdown(`${RAW_HTML}\n`, { mdx: false });
	const html = kept(RAW_HTML, KEPT_HTML);
	// MDX-RD-4.1
	expect(meaningOf(inMdx.doc.blocks)).toEqual(meaningOf([...UNKNOWN.map((raw) => kept(raw)), html]));
	const names = ["Tweet", "File", "File", null, null, "unknown", null];
	// MDX-RD-4.2
	expect(inMdx.kept).toEqual(
		[...UNKNOWN, RAW_HTML].map((raw, index) => ({
			blockId: inMdx.doc.blocks[index]?.id,
			kind: raw === RAW_HTML ? "html" : "mdx",
			name: names[index],
			raw,
		})),
	);
	// MDX-RD-4.3
	expect(meaningOf(inMarkdown.doc.blocks)).toEqual(meaningOf([html]));
	// MDX-RD-4.3
	expect([validateDoc(inMdx.doc), validateDoc(inMarkdown.doc)]).toEqual([[], []]);
});

const UNSAFE_URLS = [
	"javascript:alert(1)",
	"data:text/html,<script>",
	"//evil.example/a",
	"java\tscript:alert(1)",
	"https://example.com/\u0001",
	"/\u007f/evil.example",
];

/** 주소를 문단 링크 · 표 셀 링크 · 이미지 · `<File>` · `::file`에 하나씩 넣은 글. */
const withUrl = (url: string): string => {
	const target = `<${url.replace(/[<>]/g, "\\$&")}>`;
	return [
		`[문단](${target})`,
		`| 표 |\n| - |\n| [셀](${target}) |`,
		`![그림](${target})`,
		`<File url={${JSON.stringify(url)}} label="파일" />`,
		`::file{url="${url}" label="파일"}`,
	].join("\n\n");
};

/** 주소를 받는 내장 타입을 다시 정의한 옵션. `core`의 주소 검사도 이 정의가 대신해, 문서 검증으로는 위험한 주소가 드러나지 않는다. */
const REDEFINED = {
	blocks: ["image", "file", "table"].map((type) => ({ type, holds: "nothing" as const })),
	marks: [{ type: "link" }],
};

/** 주소를 등록한 `link` · `image` · `file` · `table`의 JSX와 지시자에 하나씩 넣은 글. */
const withDefinedUrl = (url: string): string => {
	const value = JSON.stringify(url);
	const cell = JSON.stringify([[[{ type: "text", text: "셀", marks: [{ type: "link", href: url }] }]]]);
	return [
		`<Link href={${value}}>문단</Link> :link[글]{href="${url}"}`,
		`| 표 |\n| - |\n| <Link href={${value}}>셀</Link> |`,
		`<Image src={${value}} alt="그림" />`,
		`::image{src="${url}" alt="그림"}`,
		`:::file{url="${url}" label="파일"}\n:::`,
		`<Table rows={${cell}} />`,
	].join("\n\n");
};

/** 문서가 링크 · 이미지 · 파일로 채택한 주소들. */
function adoptedUrls(doc: Doc): unknown[] {
	const urls: unknown[] = [];
	JSON.stringify(doc, (key, value) => {
		if (key === "href" || key === "src" || key === "url") urls.push(value);
		return value;
	});
	return urls;
}

it("MDX-RD-5 안전하지 않은 URL은 본문 문단·표 셀 링크와 이미지·파일 속성 어디에도 채택하지 않는다", () => {
	const { doc } = readMarkdown(UNSAFE_URLS.map(withUrl).join("\n\n"));
	const issues = validateDoc(doc);
	const written = JSON.stringify(doc);
	// MDX-RD-5.1
	expect([typed(doc, "table").length, written.includes("셀"), written.includes('"link"')]).toEqual([
		UNSAFE_URLS.length,
		true,
		false,
	]);
	// MDX-RD-5.2
	expect(typed(doc, "image", "file")).toEqual([]);
	// MDX-RD-5.3
	expect(issues).toEqual([]);
	const defined = readMarkdown(UNSAFE_URLS.map(withDefinedUrl).join("\n\n"), REDEFINED).doc;
	const safeUrl = "https://example.com/a";
	const safe = readMarkdown(withDefinedUrl(safeUrl), REDEFINED).doc;
	// MDX-RD-5.1
	expect(adoptedUrls(defined)).toEqual([]);
	// MDX-RD-5.2
	expect(typed(defined, "image", "file")).toEqual([]);
	// MDX-RD-5.2
	expect(adoptedUrls(safe)).toEqual(Array.from({ length: 7 }, () => safeUrl));
});

/** 머리글이 천 칸이고 나머지 행은 빈 표. 머리글을 넣어 `rows`행이다. */
const wideTable = (rows: number): string => {
	const line = (cell: string) => `|${`${cell}|`.repeat(1_000)}\n`;
	return line("a") + line("-") + "|\n".repeat(rows - 1);
};

it("MDX-RD-6 입력 크기 상한 초과, NUL 문자, 손상된 YAML 프런트매터, YAML·JSX 리터럴·본문 중첩 상한 초과와 JSX 태그명 충돌은 거절하고 원문 비밀값을 노출하지 않는다", () => {
	const nestedLiteral = JSON.stringify(deepObject(65));
	const broken = '---\npassword: "secret-yaml-val\n  - [broken\n---\n\n본문\n';
	const refused = [
		() => readMarkdown("가".repeat(22), { maxBytes: 64 }),
		() => readMarkdown("본문\0"),
		() => readMarkdown('---\na: "\\u0000"\n---\n'),
		() => readMarkdown('<Callout a={"\\u0000"} />', { blocks }),
		() => readMarkdown(broken),
		() => readMarkdown(`---\na: ${nestedLiteral}\n---\n`),
		() => readMarkdown(`<Callout a={${nestedLiteral}} />`, { blocks }),
		() => readMarkdown(`---\na: ${"[".repeat(65)}${"]".repeat(65)}\n---\n`),
		() => readMarkdown(`${"> ".repeat(33)}글`),
		// 동적이라 원문으로 보존할 속성
		() => readMarkdown('<Callout a={run("\\u0000")} />', { blocks }),
		() => readMarkdown("<Callout a={`\\0`} />", { blocks }),
		() => readMarkdown('<Callout {...{ a: "\\u0000" }} />', { blocks }),
		() => readMarkdown(`<Callout a={[name, ${JSON.stringify(deepObject(64))}]} />`, { blocks }),
		// 등록하지 않아 원문으로 보존할 지시자
		() => readMarkdown(":::a\n".repeat(33)),
		() => readMarkdown("> :::a\n".repeat(33)),
		() => readMarkdown(wideTable(1_001)),
		() => readMarkdown(`${wideTable(501)}\n${wideTable(501)}`),
		() =>
			readMarkdown("글", {
				blocks: [
					{ type: "code-group", holds: "blocks" },
					{ type: "codeGroup", holds: "blocks" },
				],
			}),
		() => readMarkdown("글", { blocks: [{ type: "File", holds: "nothing" }] }),
	];
	// MDX-RD-6.1
	expect(refused.map(errorCodeOf)).toEqual(refused.map(() => "BAD_REQUEST"));
	const atLimit = [
		() => readMarkdown("a".repeat(64), { maxBytes: 64 }),
		() => readMarkdown(`---\na: ${JSON.stringify(deepObject(63))}\n---\n`),
		() => readMarkdown(`${"> ".repeat(31)}글`),
		() => readMarkdown(`<Callout a={[name, ${JSON.stringify(deepObject(63))}]} />`, { blocks }),
		() => readMarkdown(`<Callout a={[${"0,".repeat(200_000)}0]} />`, { blocks }),
		() => readMarkdown(":::a\n".repeat(32)),
		() => readMarkdown(":::a\n:::\n".repeat(100)),
		() => readMarkdown("> :::a\n- :::a\n".repeat(100)),
		() => readMarkdown(`\`\`\`\n${":::a\n".repeat(33)}\`\`\`\n`),
	];
	// MDX-RD-6.1
	expect(atLimit.map(errorCodeOf)).toEqual(atLimit.map(() => "던지지 않음"));
	// MDX-RD-6.2
	expect(() => readMarkdown(broken)).toThrow(
		expect.objectContaining({ message: expect.not.stringContaining("secret-yaml-val") }),
	);
});

it("MDX-RD-7 `__proto__` 키는 거절하고, 일반 필드 이름인 `constructor`·`prototype`은 전역 프로토타입을 오염시키지 않고 안전하게 보존한다", () => {
	const before = Reflect.ownKeys(Object.prototype);
	const refused = [
		"---\n__proto__:\n  polluted: 1\n---\n",
		'<Callout __proto__="x" />',
		'<Callout data={{ "__proto__": 1 }} />',
		':::callout{__proto__="x"}\n글\n:::',
	];
	const codes = refused.map((source) => errorCodeOf(() => readMarkdown(source, { blocks })));
	const { frontmatter } = readMarkdown("---\nconstructor: ok\nprototype: safe\n---\n");
	// MDX-RD-7.1
	expect(codes).toEqual(refused.map(() => "BAD_REQUEST"));
	// MDX-RD-7.2
	expect(Object.entries(frontmatter)).toEqual([
		["constructor", "ok"],
		["prototype", "safe"],
	]);
	// MDX-RD-7.3
	expect(Reflect.ownKeys(Object.prototype)).toEqual(before);
});
