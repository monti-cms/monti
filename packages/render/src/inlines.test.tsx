import type { Doc } from "@monti-cms/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	type BlockRenderProps,
	type MarkRenderProps,
	MontiDoc,
	type MontiDocProps,
	type RenderComponents,
} from "./index";

function render(props: MontiDocProps): string {
	return renderToStaticMarkup(<MontiDoc {...props} />);
}

function text(value: string) {
	return { type: "text" as const, text: value };
}

describe("인라인과 내장 마크", () => {
	it("RND-INL-1 일반 텍스트와 강제 줄바꿈을 순서대로 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [text("첫 줄"), { type: "hardBreak" }, text("둘째 줄")],
				},
			],
		};

		const html = render({ doc });

		// RND-INL-1.1
		expect(html).toBe("<p>첫 줄<br/>둘째 줄</p>");
	});

	it("RND-INL-2 내장 서식 마크 7종을 각각 기본 HTML 태그로 감싸고 여러 마크가 겹치면 배열 순서대로 중첩한다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "b", marks: [{ type: "bold" }] },
						{ type: "text", text: "i", marks: [{ type: "italic" }] },
						{ type: "text", text: "u", marks: [{ type: "underline" }] },
						{ type: "text", text: "s", marks: [{ type: "strike" }] },
						{ type: "text", text: "c", marks: [{ type: "code" }] },
						{ type: "text", text: "p", marks: [{ type: "sup" }] },
						{ type: "text", text: "d", marks: [{ type: "sub" }] },
						{ type: "text", text: "both", marks: [{ type: "bold" }, { type: "italic" }] },
					],
				},
			],
		};

		const html = render({ doc });

		// RND-INL-2.1
		expect(html).toContain("<strong>b</strong><em>i</em><u>u</u><s>s</s><code>c</code><sup>p</sup><sub>d</sub>");
		// RND-INL-2.2
		expect(html).toContain("<strong><em>both</em></strong>");
	});

	it("RND-INL-3 안전한 주소의 링크 마크를 링크 태그로 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "1", marks: [{ type: "link", href: "https://example.com" }] },
						{ type: "text", text: "2", marks: [{ type: "link", href: "http://example.com" }] },
						{ type: "text", text: "3", marks: [{ type: "link", href: "mailto:a@example.com" }] },
						{ type: "text", text: "4", marks: [{ type: "link", href: "/posts/hello" }] },
						{ type: "text", text: "5", marks: [{ type: "link", href: "#section" }] },
					],
				},
			],
		};

		const html = render({ doc });

		// RND-INL-3.1
		expect(html).toBe(
			'<p><a href="https://example.com">1</a><a href="http://example.com">2</a><a href="mailto:a@example.com">3</a><a href="/posts/hello">4</a><a href="#section">5</a></p>',
		);
	});

	it("RND-INL-4 링크 마크의 주소가 비어 있거나 위험한 스킴, 스킴 없는 네트워크 경로, 제어 문자가 들어 있으면 링크 태그를 만들지 않고 글자만 남긴다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "A", marks: [{ type: "link" }] },
						{ type: "text", text: "B", marks: [{ type: "link", href: "" }] },
						{ type: "text", text: "C", marks: [{ type: "link", href: "javascript:alert(1)" }] },
						{ type: "text", text: "D", marks: [{ type: "link", href: "JAVASCRIPT:alert(1)" }] },
						{ type: "text", text: "E", marks: [{ type: "link", href: "data:text/html,<script>" }] },
						{ type: "text", text: "F", marks: [{ type: "link", href: "//evil.example/x" }] },
						{ type: "text", text: "G", marks: [{ type: "link", href: "/\\evil.example" }] },
						{ type: "text", text: "H", marks: [{ type: "link", href: "/\t/evil.example" }] },
					],
				},
			],
		};

		const html = render({ doc });

		// RND-INL-4.1
		expect(html).not.toContain("<a");
		// RND-INL-4.2
		expect(html).toBe("<p>ABCDEFGH</p>");
	});

	it("RND-INL-5 같은 글자에 같은 종류의 마크가 여러 번 겹쳐 있으면 중복 감싸지 않고 첫 번째 유효한 마크 하나만 적용한다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "강조", marks: [{ type: "bold" }, { type: "bold" }] },
						{
							type: "text",
							text: "링크",
							marks: [
								{ type: "link", href: "https://first.example" },
								{ type: "link", href: "https://second.example" },
							],
						},
					],
				},
			],
		};

		const html = render({ doc });

		// RND-INL-5.1
		expect({ hasStrong: html.includes("<strong>강조</strong>"), nested: html.includes("<strong><strong>") }).toEqual({
			hasStrong: true,
			nested: false,
		});
		// RND-INL-5.2
		expect({
			hasFirst: html.includes('<a href="https://first.example">링크</a>'),
			hasSecond: html.includes("second.example"),
		}).toEqual({
			hasFirst: true,
			hasSecond: false,
		});
	});
});

describe("커스텀 마크와 미등록 마크", () => {
	it("RND-MRK-1 사용자 정의 마크나 내장 마크 덮어쓰기 컴포넌트를 넘기면 해당 컴포넌트로 글자를 감싼다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "단어", marks: [{ type: "tooltip", note: "설명" }] },
						{ type: "text", text: "이동", marks: [{ type: "link", href: "/next" }] },
					],
				},
			],
		};
		let captured: MarkRenderProps | undefined;
		const components: RenderComponents = {
			tooltip: (props) => {
				if (props.kind === "mark") captured = props;
				return <span data-note={String(props.attrs.note)}>{props.children}</span>;
			},
			link: (props) => (
				<a data-custom-link="true" href={String(props.attrs.href)}>
					{props.children}
				</a>
			),
		};

		const html = render({ doc, components });

		// RND-MRK-1.1
		expect({
			html,
			kind: captured?.kind,
			type: captured?.type,
			note: captured?.mark.note,
		}).toEqual({
			html: '<p><span data-note="설명">단어</span><a data-custom-link="true" href="/next">이동</a></p>',
			kind: "mark",
			type: "tooltip",
			note: "설명",
		});
		// RND-MRK-1.2
		expect(html).toContain('data-custom-link="true"');
	});

	it("RND-MRK-2 주소가 없거나 위험한 주소가 든 링크 마크는 커스텀 링크 컴포넌트가 있어도 호출하지 않고 글자만 남긴다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "없음", marks: [{ type: "link" }] },
						{ type: "text", text: "위험", marks: [{ type: "link", href: "javascript:alert(1)" }] },
					],
				},
			],
		};
		let calls = 0;
		const components: RenderComponents = {
			link: (props) => {
				calls++;
				return <a href={String(props.attrs.href)}>{props.children}</a>;
			},
		};

		const html = render({ doc, components });

		// RND-MRK-2.1
		expect(calls).toBe(0);
		// RND-MRK-2.2
		expect(html).toBe("<p>없음위험</p>");
	});

	it("RND-MRK-3 등록되지 않은 마크나 `constructor`·`toString` 같은 이름의 마크는 오류 없이 글자만 통과시킨다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [
						{ type: "text", text: "하나", marks: [{ type: "highlight" }] },
						{ type: "text", text: "둘", marks: [{ type: "toString" }] },
						{ type: "text", text: "셋", marks: [{ type: "constructor" }] },
					],
				},
			],
		};

		const html = render({ doc, components: {} });

		// RND-MRK-3.1
		expect(html).toBe("<p>하나둘셋</p>");
	});
});

describe("각주", () => {
	it("RND-FTN-1 본문에서 참조된 각주는 본문 위치에 나타나지 않고 문서 맨 아래 각주 목록에 첫 참조 순서대로 번호를 매겨 서로 앵커로 연결한다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "second", type: "footnote", content: [text("두 번째 각주")] },
				{
					id: "p1",
					type: "paragraph",
					content: [text("본문"), { type: "footnoteRef", id: "first" }, { type: "footnoteRef", id: "second" }],
				},
				{ id: "first", type: "footnote", content: [text("첫 번째 각주")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-1.1
		expect(html).toContain(
			'<p>본문<sup><a id="fnref-1" href="#fn-1">1</a></sup><sup><a id="fnref-2" href="#fn-2">2</a></sup></p>',
		);
		// RND-FTN-1.2
		expect({
			startsWithBody: html.startsWith("<p>본문"),
			hasFootnotes: html.includes(
				'<section data-monti-footnotes=""><ol><li id="fn-1">첫 번째 각주<a href="#fnref-1" aria-label="본문으로 돌아가기">↩</a></li><li id="fn-2">두 번째 각주<a href="#fnref-2" aria-label="본문으로 돌아가기">↩</a></li></ol></section>',
			),
		}).toEqual({ startsWithBody: true, hasFootnotes: true });
		// RND-FTN-1.3
		expect({
			back1: html.includes('<a href="#fnref-1" aria-label="본문으로 돌아가기">↩</a>'),
			back2: html.includes('<a href="#fnref-2" aria-label="본문으로 돌아가기">↩</a>'),
		}).toEqual({ back1: true, back2: true });
	});

	it("RND-FTN-2 같은 각주를 본문에서 여러 번 참조하면 같은 번호를 쓰되 각 참조마다 겹치지 않는 앵커 ID를 붙인다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "p1",
					type: "paragraph",
					content: [text("앞"), { type: "footnoteRef", id: "note" }, text("뒤"), { type: "footnoteRef", id: "note" }],
				},
				{ id: "note", type: "footnote", content: [text("공통 각주")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-2.1
		expect(html).toContain(
			'<p>앞<sup><a id="fnref-1" href="#fn-1">1</a></sup>뒤<sup><a id="fnref-1-2" href="#fn-1">1</a></sup></p>',
		);
		// RND-FTN-2.2
		expect(html.match(/id="fn-1"/g)).toHaveLength(1);
	});

	it("RND-FTN-3 표 칸이나 인용 블록 안에 있는 각주 참조도 본문과 같은 순서 규칙으로 번호를 매겨 연결한다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "q1",
					type: "quote",
					children: [{ id: "p1", type: "paragraph", content: [text("인용"), { type: "footnoteRef", id: "f1" }] }],
				},
				{
					id: "t1",
					type: "table",
					attrs: { rows: [[[text("표"), { type: "footnoteRef", id: "f2" }]]] },
				},
				{ id: "f1", type: "footnote", content: [text("각주1")] },
				{ id: "f2", type: "footnote", content: [text("각주2")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-3.1
		expect({
			ref1: html.includes('id="fnref-1" href="#fn-1">1</a>'),
			ref2: html.includes('id="fnref-2" href="#fn-2">2</a>'),
		}).toEqual({ ref1: true, ref2: true });
		// RND-FTN-3.2
		expect(html).toContain(
			'<ol><li id="fn-1">각주1<a href="#fnref-1" aria-label="본문으로 돌아가기">↩</a></li><li id="fn-2">각주2<a href="#fnref-2" aria-label="본문으로 돌아가기">↩</a></li></ol>',
		);
	});

	it("RND-FTN-4 커스텀 각주 블록 컴포넌트와 돌아가기 라벨을 넘기면 각주 앵커는 유지한 채 내용과 돌아가기 라벨을 반영한다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "p1", type: "paragraph", content: [text("글"), { type: "footnoteRef", id: "f1" }] },
				{ id: "f1", type: "footnote", content: [text("주석")] },
			],
		};
		let captured: BlockRenderProps | undefined;
		const components: RenderComponents = {
			footnote: (props) => {
				if (props.kind === "block") captured = props;
				return <span data-custom-fn="true">{props.children}</span>;
			},
		};

		const html = render({ doc, components, footnoteBackLabel: "Back to content" });

		// RND-FTN-4.1
		expect({
			hasCustom: html.includes('<li id="fn-1"><span data-custom-fn="true">주석</span>'),
			kind: captured?.kind,
			type: captured?.type,
			blockId: captured?.block.id,
		}).toEqual({
			hasCustom: true,
			kind: "block",
			type: "footnote",
			blockId: "f1",
		});
		// RND-FTN-4.2
		expect(html).toContain('<a href="#fnref-1" aria-label="Back to content">↩</a></li>');
	});

	it("RND-FTN-5 본문 렌더링에 ID 접두어를 주면 제목과 각주 앵커 모두 접두어가 붙어 서로 연결된다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "h1", type: "heading", attrs: { level: 2 }, content: [text("소개")] },
				{ id: "p1", type: "paragraph", content: [text("본문"), { type: "footnoteRef", id: "f1" }] },
				{ id: "f1", type: "footnote", content: [text("설명")] },
			],
		};

		const html = render({ doc, idPrefix: "en-" });

		// RND-FTN-5.1
		expect(html).toContain('<h2 id="en-소개">소개</h2>');
		// RND-FTN-5.2
		expect({
			ref: html.includes('<sup><a id="en-fnref-1" href="#en-fn-1">1</a></sup>'),
			item: html.includes('<li id="en-fn-1">설명<a href="#en-fnref-1" aria-label="본문으로 돌아가기">↩</a></li>'),
		}).toEqual({ ref: true, item: true });
	});

	it("RND-FTN-6 대응하는 각주 블록이 없는 각주 참조나 본문에서 참조되지 않은 각주 블록은 그리지 않는다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "p1", type: "paragraph", content: [text("글"), { type: "footnoteRef", id: "missing" }] },
				{ id: "unused", type: "footnote", content: [text("미참조")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-6.1
		expect(html).not.toContain("<sup>");
		// RND-FTN-6.2
		expect(html).not.toContain("data-monti-footnotes");
	});

	it("RND-FTN-7 문서 제목에 각주 기본 ID와 같은 ID가 이미 쓰였으면 각주에 겹치지 않는 다른 ID를 배정해 연결한다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "h1", type: "heading", attrs: { level: 2 }, content: [text("fn-1")] },
				{ id: "h2", type: "heading", attrs: { level: 2 }, content: [text("fnref-1")] },
				{ id: "p1", type: "paragraph", content: [text("본문"), { type: "footnoteRef", id: "f1" }] },
				{ id: "f1", type: "footnote", content: [text("각주")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-7.1
		expect(html).toContain('<h2 id="fn-1">fn-1</h2><h2 id="fnref-1">fnref-1</h2>');
		// RND-FTN-7.2
		expect({
			ref: html.includes('<sup><a id="fnref-1-2" href="#fn-1-2">1</a></sup>'),
			item: html.includes('<li id="fn-1-2">각주<a href="#fnref-1-2" aria-label="본문으로 돌아가기">↩</a></li>'),
		}).toEqual({ ref: true, item: true });
	});

	it("RND-FTN-8 코드 블록이나 각주 본문 안에 들어 있는 각주 참조는 수집하거나 출력하지 않는다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "c1", type: "codeBlock", content: [text("x"), { type: "footnoteRef", id: "in-code" }] },
				{ id: "p1", type: "paragraph", content: [text("글"), { type: "footnoteRef", id: "outer" }] },
				{ id: "in-code", type: "footnote", content: [text("코드 각주")] },
				{ id: "outer", type: "footnote", content: [text("바깥 각주"), { type: "footnoteRef", id: "nested" }] },
				{ id: "nested", type: "footnote", content: [text("중첩 각주")] },
			],
		};

		const html = render({ doc });

		// RND-FTN-8.1
		expect({
			hasOuter: html.includes('<li id="fn-1">바깥 각주<a href="#fnref-1" aria-label="본문으로 돌아가기">↩</a></li>'),
			hasInCode: html.includes("코드 각주"),
			hasNested: html.includes("중첩 각주"),
		}).toEqual({ hasOuter: true, hasInCode: false, hasNested: false });
		// RND-FTN-8.2
		expect({
			hasCode: html.includes("<pre><code>x</code></pre>"),
			supCount: html.match(/<sup>/g)?.length ?? 0,
		}).toEqual({ hasCode: true, supCount: 1 });
	});
});
