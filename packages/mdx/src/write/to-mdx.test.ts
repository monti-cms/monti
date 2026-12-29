import { type Block, type Doc, validateDoc } from "@monti-cms/core";
import { expect, it } from "vitest";
import {
	allBlocks,
	block,
	blocks,
	code,
	deepObject,
	FILE_ID,
	kept,
	MEDIA_ID,
	marks,
	meaningOf,
	nested,
	paragraph,
	text,
} from "../__test__/docs.ts";
import { errorCodeOf } from "../__test__/errors.ts";
import { KEPT, KEPT_HTML, readMarkdown, toMdx } from "../index.ts";

const mark = (type: string, attrs: Record<string, unknown> = {}): { type: string } => ({ type, ...attrs });
const item = (children: Block[], attrs?: Record<string, unknown>): Block =>
	block("listItem", { ...(attrs ? { attrs } : {}), children });

const BUILT_IN: Doc = {
	blocks: [
		block("heading", { attrs: { level: 2 }, content: [text("제목")] }),
		block("paragraph", {
			content: [
				text("굵게", mark("bold")),
				text(" "),
				text("기울임", mark("italic")),
				text(" "),
				text("밑줄", mark("underline")),
				text(" "),
				text("취소선", mark("strike")),
				text(" "),
				text("코드", mark("code")),
				text(" "),
				text("위", mark("sup")),
				text(" "),
				text("아래", mark("sub")),
				text(" "),
				text("링크", mark("link", { href: "https://example.com/a?b=1&c=2" })),
				{ type: "footnoteRef", id: "note" },
			],
		}),
		block("bulletList", {
			children: [item([paragraph("하나"), block("bulletList", { children: [item([paragraph("하나의 하나")])] })])],
		}),
		block("orderedList", { attrs: { start: 3 }, children: [item([paragraph("셋"), paragraph("셋의 둘째 문단")])] }),
		block("checklist", {
			children: [item([paragraph("끝낸 일")], { checked: true }), item([paragraph("남은 일")], { checked: false })],
		}),
		block("quote", { children: [paragraph("인용")] }),
		block("divider"),
		block("codeBlock", { attrs: { language: "ts", meta: 'title="a.ts"' }, content: [text("const a = 1;\n\nb();")] }),
		block("table", {
			attrs: {
				header: true,
				rows: [
					[[text("이름")], [text("값")]],
					[[text("a|b", mark("bold"))], []],
				],
			},
		}),
		block("image", { attrs: { mediaId: MEDIA_ID, alt: "미디어 그림" } }),
		block("file", { attrs: { mediaId: FILE_ID, label: "자료" } }),
		block("image", { attrs: { src: "https://example.com/a.png", alt: "바깥 그림", caption: '"설명"' } }),
		block("file", { attrs: { url: "https://example.com/a.pdf", label: "바깥 파일" } }),
		block("footnote", { id: "note", content: [text("각주 글")] }),
	],
};

const FRONTMATTER = {
	title: "첫 글",
	code: "001",
	count: 1,
	open: true,
	none: null,
	tags: ["a", 2],
	seo: { on: false },
};

it("MDX-WR-1 내장 블록과 인라인 마크, 외부 이미지·파일, 프런트매터를 MDX로 쓰고 다시 읽으면 의미가 그대로 왕복한다", () => {
	const written = toMdx(BUILT_IN, { frontmatter: FRONTMATTER });
	const read = readMarkdown(written);
	// MDX-WR-1.1
	expect(written).toBe(`---
title: "첫 글"
code: "001"
count: 1
open: true
none: null
tags:
  - "a"
  - 2
seo:
  on: false
---

## 제목

**굵게** *기울임* <u>밑줄</u> ~~취소선~~ \`코드\` <sup>위</sup> <sub>아래</sub> [링크](https://example.com/a?b=1\\&c=2)[^note]

- 하나
  - 하나의 하나

3. 셋

   셋의 둘째 문단

- [x] 끝낸 일
- [ ] 남은 일

> 인용

***

\`\`\`ts title="a.ts"
const a = 1;

b();
\`\`\`

| 이름 | 값 |
| - | - |
| **a\\|b** | |

![미디어 그림](media:${MEDIA_ID})

[자료](media:${FILE_ID})

![바깥 그림](https://example.com/a.png "\\"설명\\"")

<File label="바깥 파일" url="https://example.com/a.pdf" />

[^note]: 각주 글
`);
	// MDX-WR-1.2
	expect(validateDoc(read.doc)).toEqual([]);
	// MDX-WR-1.2
	expect([read.frontmatter, meaningOf(read.doc.blocks)]).toEqual([FRONTMATTER, meaningOf(BUILT_IN.blocks)]);
});

const TWEET = '<Tweet id="1" />';
const COMMENT = "<!-- raw comment -->";
const RAW_HTML = '<div class="raw">원시</div>';

/** 커스텀 블록과 마크, 보존 블록이 든 문서. `attrs`는 바깥 `callout`의 속성이다. */
const customDoc = (attrs: Record<string, unknown>): Doc => ({
	blocks: [
		block("callout", {
			attrs,
			children: [
				block("callout", { attrs: { tone: "info" }, children: [paragraph("안쪽")] }),
				block("embed", { attrs: { url: "https://example.com" } }),
			],
		}),
		paragraph("두 마크", mark("color", { tone: "red" }), mark("tooltip", { tip: "도움말" })),
		kept(TWEET),
		kept(COMMENT, KEPT_HTML),
		kept(RAW_HTML, KEPT_HTML),
	],
});

it('MDX-WR-2 커스텀 블록과 마크를 기본 JSX와 선택 `syntax: "directive"` 양쪽으로 출력하고, 보존 블록과 같은 언어 이름의 일반 코드 펜스를 구분해 왕복한다', () => {
	const jsxDoc = customDoc({ tone: "warning", open: true, count: 2, tags: ["a", 1] });
	jsxDoc.blocks.push(code(TWEET, KEPT), code(RAW_HTML, KEPT_HTML));
	const directiveDoc = customDoc({ tone: "warning", count: 2 });
	const jsx = toMdx(jsxDoc);
	const directive = toMdx(directiveDoc, { syntax: "directive" });
	const [readJsx, readDirective] = [jsx, directive].map((source) => readMarkdown(source, { mdx: true, blocks, marks }));
	const raws = [TWEET, COMMENT, RAW_HTML];
	// MDX-WR-2.1
	expect(jsx).toBe(`<Callout count={2} open={true} tags={["a",1]} tone="warning">

<Callout tone="info">

안쪽

</Callout>

<Embed url="https://example.com" />

</Callout>

<Color tone="red"><Tooltip tip="도움말">두 마크</Tooltip></Color>

${raws.join("\n\n")}

\`\`\`${KEPT}
${TWEET}
\`\`\`

\`\`\`${KEPT_HTML}
${RAW_HTML}
\`\`\`
`);
	// MDX-WR-2.2
	expect(directive).toBe(`::::callout{count="2" tone="warning"}
:::callout{tone="info"}
안쪽
:::

::embed{url="https://example.com"}
::::

:color[:tooltip[두 마크]{tip="도움말"}]{tone="red"}

${raws.join("\n\n")}
`);
	// MDX-WR-2.3
	expect([meaningOf(readJsx?.doc.blocks), readJsx?.kept.map(({ raw }) => raw)]).toEqual([
		meaningOf(jsxDoc.blocks),
		raws,
	]);
	// MDX-WR-2.4
	expect([meaningOf(readDirective?.doc.blocks), readDirective?.kept.map(({ raw }) => raw)]).toEqual([
		meaningOf(customDoc({ tone: "warning", count: "2" }).blocks),
		raws,
	]);
	const brackets: Doc = {
		blocks: [
			...["a[0]", "a]b", "[", "\\]", "\\\\[x"].map((value) => paragraph(value, mark("code"), mark("color"))),
			block("heading", {
				attrs: { level: 1 },
				content: [{ type: "footnoteRef", id: "note" }, text("글", mark("color"))],
			}),
			block("footnote", { id: "note", content: [text("각주")] }),
		],
	};
	const bracketed = toMdx(brackets, { syntax: "directive" });
	// MDX-WR-2.2
	expect(bracketed.split("\n\n").slice(0, 6)).toEqual([
		":color[`a[0]`]",
		":color[`a\\]b`]",
		":color[`\\[`]",
		":color[`\\\\\\]`]",
		":color[`\\\\\\\\\\[x`]",
		"# [^note]:color[글]",
	]);
	// MDX-WR-2.4
	expect(meaningOf(readMarkdown(bracketed, { blocks, marks }).doc.blocks)).toEqual(meaningOf(brackets.blocks));
});

it("MDX-WR-3 `mediaUrl` 매핑을 주면 이미지와 파일 블록의 `mediaId`가 매핑된 주소로 출력된다", () => {
	const doc: Doc = {
		blocks: [
			block("image", { attrs: { mediaId: MEDIA_ID, alt: "그림" } }),
			block("file", { attrs: { mediaId: FILE_ID, label: "자료" } }),
		],
	};
	const mapped = toMdx(doc, { mediaUrl: (id) => `https://cdn.example/${id}` });
	// MDX-WR-3.1
	expect(mapped).toBe(`![그림](https://cdn.example/${MEDIA_ID})\n\n[자료](https://cdn.example/${FILE_ID})\n`);
	// MDX-WR-3.2
	expect(toMdx(doc)).toBe(`![그림](media:${MEDIA_ID})\n\n[자료](media:${FILE_ID})\n`);
});

it("MDX-WR-4 `null`·빈 문서, 코드 안의 백틱, 문단 시작 마크업 특수 문자를 안전하게 처리하고, 잘못된 `syntax`와 다시 읽을 수 없는 NUL·`__proto__`·깊이 초과 입력은 거절한다", () => {
	const plain: Doc = {
		blocks: ["# 제목 아님", "- 목록 아님", "1. 번호 아님", "**별표**"].map((line) => paragraph(line)),
	};
	const withAttrs = (attrs: Record<string, unknown>): Doc => ({ blocks: [block("embed", { attrs })] });
	const refused = [
		() => toMdx(plain, { syntax: "yaml" as "jsx" }),
		() => toMdx(withAttrs({ url: "a\0b" })),
		() => toMdx(plain, { frontmatter: { "a\0b": 1 } }),
		() => toMdx(plain, { frontmatter: JSON.parse('{ "__proto__": 1 }') }),
		() => toMdx(withAttrs({ data: deepObject(65) })),
		() => toMdx(nested(34)),
	];
	const atLimit = [() => toMdx(withAttrs({ data: deepObject(63) })), () => toMdx(nested(32))];
	// MDX-WR-4.1
	expect([toMdx(null), toMdx({ blocks: [] })]).toEqual(["", ""]);
	// MDX-WR-4.2
	expect(toMdx({ blocks: [code("```\nx\n```", "md"), paragraph("a`b", mark("code"))] })).toBe(
		"````md\n```\nx\n```\n````\n\n``a`b``\n",
	);
	// MDX-WR-4.3
	expect(meaningOf(allBlocks(readMarkdown(toMdx(plain)).doc))).toEqual(meaningOf(plain.blocks));
	// MDX-WR-4.3
	expect(refused.map(errorCodeOf)).toEqual(refused.map(() => "BAD_REQUEST"));
	// MDX-WR-4.3
	expect(atLimit.map(errorCodeOf)).toEqual(["던지지 않음", "던지지 않음"]);
});
