import type { Block, Doc } from "@monti-cms/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	type BlockRenderProps,
	isSafeUrl,
	MontiDoc,
	type MontiDocProps,
	type RenderComponents,
	type RenderComponentsFor,
	type RenderMedia,
	tocOf,
} from "./index";

function render(props: MontiDocProps): string {
	return renderToStaticMarkup(<MontiDoc {...props} />);
}

function text(value: string) {
	return { type: "text" as const, text: value };
}

function paragraph(id: string, value: string): Block {
	return { id, type: "paragraph", content: [text(value)] };
}

function heading(id: string, value: string, level?: unknown): Block {
	return {
		id,
		type: "heading",
		attrs: level === undefined ? undefined : { level },
		content: [text(value)],
	};
}

function nestedQuotes(depth: number, innerChildren: Block[]): Block {
	let current: Block[] = innerChildren;
	for (let level = depth; level >= 1; level--) {
		current = [{ id: `q-${level}`, type: "quote", children: current }];
	}
	return current[0];
}

describe("목차 · 제목 ID", () => {
	it("RND-TOC-1 문서의 제목 블록에서 읽기 순서대로 목차 항목을 뽑아낸다", () => {
		const doc: Doc = {
			blocks: [
				heading("h1", "안녕 Cafe\u0301 World", 1),
				{ id: "q1", type: "quote", children: [heading("h2", "인용 제목", 3)] },
				{
					id: "h3",
					type: "heading",
					attrs: { level: 2 },
					content: [text("  첫 줄"), { type: "hardBreak" }, text("둘째 줄  ")],
				},
			],
		};

		const toc = tocOf(doc);

		// RND-TOC-1.1
		expect(toc).toEqual([
			{ id: "안녕-cafe\u0301-world", level: 1, text: "안녕 Cafe\u0301 World" },
			{ id: "인용-제목", level: 3, text: "인용 제목" },
			{ id: "첫-줄-둘째-줄", level: 2, text: "첫 줄 둘째 줄" },
		]);
		// RND-TOC-1.2
		expect(toc[0]?.id).toContain("e\u0301");
		// RND-TOC-1.3
		expect(toc[2]?.text).toBe("첫 줄 둘째 줄");
	});

	it("RND-TOC-2 같은 제목이 여러 번 나오면 뒤에 나온 제목마다 겹치지 않는 번호를 붙여 ID를 구분한다", () => {
		const doc: Doc = {
			blocks: [heading("h1", "소개", 2), heading("h2", "소개-2", 2), heading("h3", "소개", 2)],
		};

		const toc = tocOf(doc);

		// RND-TOC-2.1
		expect(toc.map((item) => item.id)).toEqual(["소개", "소개-2", "소개-3"]);
	});

	it("RND-TOC-3 본문 제목 요소에 목차와 같은 앵커 ID와 제목 단계 태그를 붙인다", () => {
		const doc: Doc = {
			blocks: [heading("h1", "소개", 1), heading("h2", "소개-2", 3), heading("h3", "소개", 6)],
		};

		const html = render({ doc });

		// RND-TOC-3.1
		expect(html).toBe('<h1 id="소개">소개</h1><h3 id="소개-2">소개-2</h3><h6 id="소개-3">소개</h6>');
	});

	it("RND-TOC-4 목차 추출에 접두어를 주면 모든 제목 ID 앞에 해당 접두어가 붙는다", () => {
		const doc: Doc = {
			blocks: [heading("h1", "소개", 2), heading("h2", "소개", 2)],
		};

		const toc = tocOf(doc, { idPrefix: "ko-" });

		// RND-TOC-4.1
		expect(toc.map((item) => item.id)).toEqual(["ko-소개", "ko-소개-2"]);
	});

	it("RND-TOC-5 글자가 없거나 기호만 있는 제목에는 기본 앵커 ID를 부여한다", () => {
		const doc: Doc = {
			blocks: [{ id: "h1", type: "heading", attrs: { level: 2 }, content: [] }, heading("h2", "!!!", 2)],
		};

		const toc = tocOf(doc);

		// RND-TOC-5.1
		expect(toc.map((item) => item.id)).toEqual(["section", "section-2"]);
	});

	it("RND-TOC-6 제목 단계가 1~6 정수가 아니거나 비어 있으면 목차에서 2단계로 정규화한다", () => {
		const doc: Doc = {
			blocks: [heading("h1", "생략"), heading("h2", "영", 0), heading("h3", "칠", 7), heading("h4", "소수", 2.5)],
		};

		const toc = tocOf(doc);

		// RND-TOC-6.1
		expect(toc.map((item) => item.level)).toEqual([2, 2, 2, 2]);
	});

	it("RND-TOC-7 제목 단계가 1~6 정수가 아니거나 비어 있으면 본문에서 2단계 제목 태그로 그린다", () => {
		const doc: Doc = {
			blocks: [heading("h1", "생략"), heading("h2", "영", 0), heading("h3", "칠", 7), heading("h4", "소수", 2.5)],
		};

		const html = render({ doc });

		// RND-TOC-7.1
		expect(html).toBe('<h2 id="생략">생략</h2><h2 id="영">영</h2><h2 id="칠">칠</h2><h2 id="소수">소수</h2>');
	});

	it("RND-TOC-8 목차 추출은 블록 중첩 32단계 안의 제목만 포함하고 33단계부터는 멈춘다", () => {
		const doc: Doc = {
			blocks: [
				nestedQuotes(31, [
					heading("h32", "서른두번째", 2),
					{ id: "q-32", type: "quote", children: [heading("h33", "서른세번째", 2)] },
				]),
			],
		};

		const toc = tocOf(doc);

		// RND-TOC-8.1
		expect(toc.map((item) => item.text)).toEqual(["서른두번째"]);
	});
});

describe("내장 블록", () => {
	it("RND-BLK-1 문단, 인용, 구분선 블록을 기본 HTML 태그로 그린다", () => {
		const doc: Doc = {
			blocks: [
				paragraph("p1", "첫 문단"),
				{ id: "q1", type: "quote", children: [paragraph("p2", "인용 글")] },
				{ id: "d1", type: "divider" },
			],
		};

		const html = render({ doc });

		// RND-BLK-1.1
		expect(html).toContain("<p>첫 문단</p>");
		// RND-BLK-1.2
		expect(html).toContain("<blockquote><p>인용 글</p></blockquote>");
		// RND-BLK-1.3
		expect(html).toContain("<hr/>");
	});

	it("RND-BLK-2 코드 블록은 안의 글자와 줄바꿈을 서식 해석 없이 그대로 출력하고 유효한 언어 이름을 클래스로 붙인다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "c1",
					type: "codeBlock",
					attrs: { language: " ts " },
					content: [
						{ type: "text", text: "const x = 1;", marks: [{ type: "bold" }] },
						{ type: "hardBreak" },
						text("const y = 2;"),
					],
				},
				{
					id: "c2",
					type: "codeBlock",
					content: [text("plain")],
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-2.1
		expect(html).toContain('<pre><code class="language-ts">const x = 1;\nconst y = 2;</code></pre>');
		// RND-BLK-2.2
		expect(html).not.toContain("<strong>");
		// RND-BLK-2.3
		expect(html).toContain("<pre><code>plain</code></pre>");
	});

	it("RND-BLK-3 글머리 목록과 번호 목록을 기본 목록 태그로 그리고 시작 번호가 2 이상인 번호 목록에는 시작 번호를 붙인다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "ul1",
					type: "bulletList",
					children: [
						{
							id: "li1",
							type: "listItem",
							children: [
								paragraph("p1", "바깥"),
								{
									id: "ul2",
									type: "bulletList",
									children: [{ id: "li2", type: "listItem", children: [paragraph("p2", "안쪽")] }],
								},
							],
						},
					],
				},
				{
					id: "ol1",
					type: "orderedList",
					children: [{ id: "li3", type: "listItem", children: [paragraph("p3", "하나")] }],
				},
				{
					id: "ol2",
					type: "orderedList",
					attrs: { start: 3 },
					children: [{ id: "li4", type: "listItem", children: [paragraph("p4", "셋")] }],
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-3.1
		expect(html).toContain("<ul><li><p>바깥</p><ul><li><p>안쪽</p></li></ul></li></ul>");
		// RND-BLK-3.2
		expect(html).toContain("<ol><li><p>하나</p></li></ol>");
		// RND-BLK-3.3
		expect(html).toContain('<ol start="3"><li><p>셋</p></li></ol>');
	});

	it("RND-BLK-4 체크리스트의 각 항목은 완료 여부에 따라 읽기 전용 체크박스와 함께 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "cl1",
					type: "checklist",
					children: [
						{ id: "ci1", type: "listItem", attrs: { checked: true }, children: [paragraph("p1", "완료")] },
						{ id: "ci2", type: "listItem", children: [paragraph("p2", "미완")] },
					],
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-4.1
		expect(html).toContain('<ul data-monti-checklist="">');
		// RND-BLK-4.2
		expect(html).toContain(
			'<li data-checked="true"><input type="checkbox" disabled="" readOnly="" checked=""/><p>완료</p></li>',
		);
		// RND-BLK-4.3
		expect(html).toContain('<li data-checked="false"><input type="checkbox" disabled="" readOnly=""/><p>미완</p></li>');
	});

	it("RND-BLK-5 머리글 행이 있는 표는 첫 행을 머리글로, 나머지 행을 본문으로 그리고 각 칸 안의 서식도 함께 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "t1",
					type: "table",
					attrs: {
						header: true,
						rows: [
							[[{ type: "text", text: "이름", marks: [{ type: "bold" }] }]],
							[[{ type: "text", text: "문서", marks: [{ type: "link", href: "https://example.com" }] }]],
						],
					},
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-5.1
		expect(html).toContain("<table><thead><tr><th><strong>이름</strong></th></tr></thead>");
		// RND-BLK-5.2
		expect(html).toContain('<tbody><tr><td><a href="https://example.com">문서</a></td></tr></tbody></table>');
	});

	it("RND-BLK-6 머리글 행이 없는 표는 모든 행을 본문으로 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "t1",
					type: "table",
					attrs: {
						rows: [[[text("A")]], [[text("B")]]],
					},
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-6.1
		expect(html).toBe("<table><tbody><tr><td>A</td></tr><tr><td>B</td></tr></tbody></table>");
	});

	it("RND-BLK-7 머리글 행만 있고 본문 행이 없는 표는 빈 본문 영역을 만들지 않는다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "t1",
					type: "table",
					attrs: {
						header: true,
						rows: [[[text("단독 머리글")]]],
					},
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-7.1
		expect(html).toBe("<table><thead><tr><th>단독 머리글</th></tr></thead></table>");
	});

	it("RND-BLK-8 코드 블록 언어 이름에 공백이나 허용되지 않은 기호가 섞여 있으면 언어 클래스를 붙이지 않는다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "c1", type: "codeBlock", attrs: { language: "ts extra-class" }, content: [text("a")] },
				{ id: "c2", type: "codeBlock", attrs: { language: "js/bad" }, content: [text("b")] },
				{ id: "c3", type: "codeBlock", attrs: { language: "   " }, content: [text("c")] },
			],
		};

		const html = render({ doc });

		// RND-BLK-8.1
		expect(html).toBe("<pre><code>a</code></pre><pre><code>b</code></pre><pre><code>c</code></pre>");
	});

	it("RND-BLK-9 번호 목록의 시작 번호가 1이거나 양의 정수가 아니면 시작 번호 속성을 생략한다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "o1", type: "orderedList", attrs: { start: 1 }, children: [] },
				{ id: "o2", type: "orderedList", attrs: { start: 0 }, children: [] },
				{ id: "o3", type: "orderedList", attrs: { start: -2 }, children: [] },
				{ id: "o4", type: "orderedList", attrs: { start: 1.5 }, children: [] },
			],
		};

		const html = render({ doc });

		// RND-BLK-9.1
		expect(html).toBe("<ol></ol><ol></ol><ol></ol><ol></ol>");
	});

	it("RND-BLK-10 표에 비정상 행·칸·인라인이나 위험 링크가 섞여 있어도 오류 없이 안전한 내용만 그린다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "t-empty", type: "table", attrs: { rows: [] } },
				{ id: "t-bad", type: "table", attrs: { rows: "not-an-array" } },
				{
					id: "t-mix",
					type: "table",
					attrs: {
						rows: [
							null,
							[
								"잘못된 칸",
								[{ type: "text", text: {} }],
								[{ type: "text", text: "위험", marks: [{ type: "link", href: "javascript:alert(1)" }] }],
								[text("정상")],
							],
						],
					},
				},
			],
		};

		const html = render({ doc });

		// RND-BLK-10.1
		expect(html.match(/<table>/g)).toHaveLength(1);
		// RND-BLK-10.2
		expect(html).toContain("<td></td><td></td>");
		// RND-BLK-10.3
		expect(html).toContain("<td>위험</td><td>정상</td>");
	});

	it("RND-BLK-11 본문 렌더링은 블록 중첩 32단계까지는 정상으로 그리고 33단계부터는 각주 참조를 포함해 그리지 않고 멈춘다", () => {
		const doc: Doc = {
			blocks: [
				nestedQuotes(31, [
					heading("h32", "서른두번째", 2),
					{ id: "p32", type: "paragraph", content: [text("본문32"), { type: "footnoteRef", id: "deep-ok" }] },
					{
						id: "q-32",
						type: "quote",
						children: [
							heading("h33", "서른세번째", 2),
							{ id: "p33", type: "paragraph", content: [text("본문33"), { type: "footnoteRef", id: "deep-cut" }] },
						],
					},
				]),
				{ id: "deep-ok", type: "footnote", content: [text("허용 각주")] },
				{ id: "deep-cut", type: "footnote", content: [text("차단 각주")] },
			],
		};

		const html = render({ doc });

		// RND-BLK-11.1
		expect({ hasHeading32: html.includes('id="서른두번째"'), hasFn32: html.includes("허용 각주") }).toEqual({
			hasHeading32: true,
			hasFn32: true,
		});
		// RND-BLK-11.2
		expect({ hasHeading33: html.includes("서른세번째"), hasFn33: html.includes("차단 각주") }).toEqual({
			hasHeading33: false,
			hasFn33: false,
		});
	});

	it("RND-BLK-12 표 블록에 유효한 열 폭 비율이 있으면 `colgroup`으로 너비를 지정하고 비정상 값은 무시한다", () => {
		const twoColumnTable = (id: string, colWidths: unknown): Block => ({
			id,
			type: "table",
			attrs: { colWidths, rows: [[[text("왼쪽")], [text("오른쪽")]]] },
		});
		const doc: Doc = {
			blocks: [
				twoColumnTable("t1", [30, 70]),
				twoColumnTable("t2", [-10, 110]),
				twoColumnTable("t3", [50]),
				twoColumnTable("t4", [Number.NaN, 50]),
			],
		};

		const html = render({ doc });

		const body = "<tbody><tr><td>왼쪽</td><td>오른쪽</td></tr></tbody>";
		// RND-BLK-12.1
		expect(html).toContain(
			`<table><colgroup><col style="width:30%"/><col style="width:70%"/></colgroup>${body}</table>`,
		);
		// RND-BLK-12.2
		expect(html).toContain(`<table>${body}</table>`.repeat(3));
	});

	it("RND-BLK-13 문단·제목·인용 블록에 유효한 정렬 속성이 있으면 `data-align`으로 출력하고 비정상 값은 생략한다", () => {
		const doc: Doc = {
			blocks: [
				{ ...paragraph("p1", "가운데 문단"), attrs: { align: "center" } },
				{ ...heading("h1", "오른쪽 제목"), attrs: { level: 2, align: "right" } },
				{ id: "q1", type: "quote", attrs: { align: "left" }, children: [paragraph("p2", "왼쪽 인용")] },
				{ ...paragraph("p3", "양쪽 문단"), attrs: { align: "justify" } },
			],
		};

		const html = render({ doc });

		// RND-BLK-13.1
		expect(html).toMatch(
			/<p data-align="center">가운데 문단<\/p><h2 id="[^"]+" data-align="right">오른쪽 제목<\/h2><blockquote data-align="left"><p>왼쪽 인용<\/p><\/blockquote>/,
		);
		// RND-BLK-13.2
		expect(html).toContain("<p>양쪽 문단</p>");
	});
});

describe("이미지 · 파일 미디어 연결", () => {
	const ID_A = "550e8400-e29b-41d4-a716-446655440001";
	const ID_B = "550e8400-e29b-41d4-a716-446655440002";
	const ID_C = "550e8400-e29b-41d4-a716-446655440003";

	it("RND-MED-1 이미지 블록은 전달된 미디어 배열에서 주소를 찾아 이미지와 캡션을 그린다", () => {
		const mediaList: RenderMedia[] = [
			{ id: ID_A, url: "https://cdn.example/a.png", width: 800, height: 600 },
			{ id: ID_B, url: "https://cdn.example/b.png", width: null, height: null },
		];
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { mediaId: ID_A.toUpperCase(), alt: "예시", caption: "설명" } },
				{ id: "i2", type: "image", attrs: { mediaId: ID_B } },
			],
		};

		const html = render({ doc, media: mediaList });

		// RND-MED-1.1
		expect(html).toContain(
			'<figure><img src="https://cdn.example/a.png" alt="예시" width="800" height="600"/><figcaption>설명</figcaption></figure>',
		);
		// RND-MED-1.2
		expect(html).toContain('<figure><img src="https://cdn.example/b.png" alt=""/></figure>');
	});

	it("RND-MED-2 파일 블록은 맵 형태의 미디어 정보로 다운로드 링크를 그린다", () => {
		const mediaMap = new Map<string, RenderMedia>([
			[ID_A, { id: ID_A, url: "https://cdn.example/1.pdf", filename: "report.pdf" }],
			[ID_B, { id: ID_B, url: "https://cdn.example/2.pdf", filename: "guide.pdf" }],
			[ID_C, { id: ID_C, url: "https://cdn.example/3.bin" }],
		]);
		const doc: Doc = {
			blocks: [
				{ id: "f1", type: "file", attrs: { mediaId: ID_A, label: "보고서 내려받기" } },
				{ id: "f2", type: "file", attrs: { mediaId: ID_B } },
				{ id: "f3", type: "file", attrs: { mediaId: ID_C } },
			],
		};

		const html = render({ doc, media: mediaMap });

		// RND-MED-2.1
		expect(html).toContain(
			'<div data-monti-file=""><a href="https://cdn.example/1.pdf" download="report.pdf">보고서 내려받기</a></div>',
		);
		// RND-MED-2.2
		expect(html).toContain(
			'<div data-monti-file=""><a href="https://cdn.example/2.pdf" download="guide.pdf">guide.pdf</a></div>',
		);
		// RND-MED-2.3
		expect(html).toContain(
			'<div data-monti-file=""><a href="https://cdn.example/3.bin" download="">https://cdn.example/3.bin</a></div>',
		);
	});

	it("RND-MED-3 일반 객체 형태로 넘긴 미디어 정보에서도 이미지와 파일을 찾아 그린다", () => {
		const mediaRecord: Record<string, RenderMedia> = {
			[ID_A]: { id: ID_A, url: "https://cdn.example/pic.jpg" },
			[ID_B]: { id: ID_B, url: "https://cdn.example/doc.pdf", filename: "doc.pdf" },
		};
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { mediaId: ID_A, alt: "사진" } },
				{ id: "f1", type: "file", attrs: { mediaId: ID_B } },
			],
		};

		const html = render({ doc, media: mediaRecord });

		// RND-MED-3.1
		expect(html).toContain('<figure><img src="https://cdn.example/pic.jpg" alt="사진"/></figure>');
		// RND-MED-3.2
		expect(html).toContain(
			'<div data-monti-file=""><a href="https://cdn.example/doc.pdf" download="doc.pdf">doc.pdf</a></div>',
		);
	});

	it("RND-MED-4 미디어 목록에 없어도 블록에 직접 적은 안전한 주소로 이미지와 파일을 그린다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { src: "https://example.com/direct.png", alt: "직접" } },
				{ id: "f1", type: "file", attrs: { url: "/files/manual.pdf", label: "설명서" } },
			],
		};

		const html = render({ doc });

		// RND-MED-4.1
		expect(html).toContain('<figure><img src="https://example.com/direct.png" alt="직접"/></figure>');
		// RND-MED-4.2
		expect(html).toContain('<div data-monti-file=""><a href="/files/manual.pdf" download="">설명서</a></div>');
	});

	it("RND-MED-5 다중 미디어를 참조하는 커스텀 블록에는 안전한 미디어 목록을 순서대로 넘긴다", () => {
		const mediaList: RenderMedia[] = [
			{ id: ID_A, url: "https://cdn.example/1.png" },
			{ id: ID_B, url: "https://cdn.example/2.png" },
			{ id: ID_C, url: "javascript:alert(1)" },
		];
		const doc: Doc = {
			blocks: [
				{
					id: "g1",
					type: "gallery",
					attrs: { mediaIds: [ID_B.toUpperCase(), "missing-id", ID_C, ID_A] },
				},
			],
		};
		let received: RenderMedia[] | undefined;
		const components: RenderComponents = {
			gallery: (props) => {
				if (props.kind === "block") received = props.mediaList;
				return <div data-gallery={received?.length ?? 0} />;
			},
		};

		render({ doc, media: mediaList, components });

		// RND-MED-5.1
		expect(received).toEqual([
			{ id: ID_B, url: "https://cdn.example/2.png" },
			{ id: ID_A, url: "https://cdn.example/1.png" },
		]);
	});

	it("RND-MED-6 미디어 목록에 없는 ID를 가리키는 이미지와 파일 블록은 주소 없이 빈 이미지와 자리표시 링크로 그린다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { mediaId: ID_A, alt: "없는 이미지", caption: "캡션" } },
				{ id: "f1", type: "file", attrs: { mediaId: ID_B, label: "없는 파일" } },
			],
		};

		const html = render({ doc, media: [] });

		// RND-MED-6.1
		expect(html).toContain('<figure><img alt="없는 이미지"/><figcaption>캡션</figcaption></figure>');
		// RND-MED-6.2
		expect(html).toContain('<div data-monti-file=""><a>없는 파일</a></div>');
	});

	it("RND-MED-7 미디어 주소나 직접 적은 주소가 허용되지 않은 URL 스킴이거나 제어 문자를 포함하면 주소 속성을 빼고 그린다", () => {
		const mediaList: RenderMedia[] = [
			{ id: ID_A, url: "javascript:alert(1)" },
			{ id: ID_B, url: "data:image/svg+xml,<svg/>" },
			{ id: ID_C, url: "//evil.example/a.png" },
			{ id: "550e8400-e29b-41d4-a716-446655440004", url: "https://cdn.example/\na.pdf" },
		];
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { mediaId: ID_A, alt: "a" } },
				{ id: "i2", type: "image", attrs: { mediaId: ID_B, alt: "b" } },
				{ id: "i3", type: "image", attrs: { mediaId: ID_C, alt: "c" } },
				{ id: "f1", type: "file", attrs: { mediaId: "550e8400-e29b-41d4-a716-446655440004", label: "d" } },
				{ id: "i4", type: "image", attrs: { src: "javascript:alert(2)", alt: "e" } },
			],
		};

		const html = render({ doc, media: mediaList });

		// RND-MED-7.1
		expect(html).not.toContain("src=");
		// RND-MED-7.2
		expect({ hasHref: html.includes("href="), hasDownload: html.includes("download") }).toEqual({
			hasHref: false,
			hasDownload: false,
		});
		// RND-MED-7.3
		expect(html).not.toMatch(/javascript:|data:|\/\/evil\.example/);
	});

	it("RND-MED-8 위험한 미디어 주소는 커스텀 블록 컴포넌트에도 넘기지 않는다", () => {
		const mediaList: RenderMedia[] = [{ id: ID_A, url: "javascript:alert(1)" }];
		const doc: Doc = {
			blocks: [{ id: "i1", type: "image", attrs: { mediaId: ID_A } }],
		};
		let received: RenderMedia | undefined = { id: "sentinel", url: "https://sentinel.example" };
		const components: RenderComponents = {
			image: (props) => {
				if (props.kind === "block") received = props.media;
				return <div />;
			},
		};

		render({ doc, media: mediaList, components });

		// RND-MED-8.1
		expect(received).toBeUndefined();
	});

	it("RND-MED-9 미디어 객체가 프로토타입에서 상속받은 속성은 유효한 미디어로 취급하지 않는다", () => {
		const inheritedMedia = Object.create({
			[ID_A]: { id: ID_A, url: "https://cdn.example/a.png" },
		}) as Record<string, RenderMedia>;
		const doc: Doc = {
			blocks: [{ id: "i1", type: "image", attrs: { mediaId: ID_A, alt: "상속" } }],
		};

		const html = render({ doc, media: inheritedMedia });

		// RND-MED-9.1
		expect(html).toBe('<figure><img alt="상속"/></figure>');
	});

	it("RND-MED-10 이미지 블록의 장식 여부, 정렬, 너비 비율을 시맨틱 속성과 스타일로 반영한다", () => {
		const mediaList: RenderMedia[] = [
			{ id: ID_A, url: "https://cdn.example/deco.png" },
			{ id: ID_B, url: "https://cdn.example/right.png" },
			{ id: ID_C, url: "https://cdn.example/bad.png" },
		];
		const doc: Doc = {
			blocks: [
				{ id: "i1", type: "image", attrs: { mediaId: ID_A, decorative: true, alt: "무시할 설명" } },
				{ id: "i2", type: "image", attrs: { mediaId: ID_B, align: "right", widthPercent: 60 } },
				{ id: "i3", type: "image", attrs: { mediaId: ID_C, align: "diagonal", widthPercent: 150 } },
			],
		};

		const html = render({ doc, media: mediaList });

		// RND-MED-10.1
		expect(html).toContain('<img src="https://cdn.example/deco.png" alt=""/>');
		// RND-MED-10.2
		expect(html).toContain(
			'<figure data-align="right" style="width:60%"><img src="https://cdn.example/right.png" alt=""/></figure>',
		);
		// RND-MED-10.3
		expect(html).toContain('<figure><img src="https://cdn.example/bad.png" alt=""/></figure>');
	});
});

describe("커스텀 블록과 유틸", () => {
	const ID_A = "550e8400-e29b-41d4-a716-446655440001";

	it("RND-EXT-1 사용자 정의 블록 컴포넌트를 넘기면 해당 블록의 속성과 렌더링된 자식을 받아 그린다", () => {
		const doc: Doc = {
			blocks: [
				{
					id: "co1",
					type: "callout",
					attrs: { tone: "warn" },
					children: [paragraph("p1", "주의")],
				},
			],
		};
		let captured: BlockRenderProps<{ tone: "info" | "warn"; count?: string }> | undefined;
		const calloutSchema = {
			_input: {} as { tone: "info" | "warn"; count?: string },
			parse: (v: unknown) => v as { tone: "info" | "warn"; count: number },
		};
		type CustomBlocks = readonly [{ type: "callout"; holds: "blocks"; attrs: typeof calloutSchema }];
		const components = {
			callout: (props) => {
				captured = props;
				const tone: "info" | "warn" = props.attrs.tone;
				const count: string | undefined = props.attrs.count;
				return (
					<aside data-tone={tone} data-count={count}>
						{props.children}
					</aside>
				);
			},
		} satisfies RenderComponentsFor<CustomBlocks>;

		const html = render({ doc, components });

		// RND-EXT-1.1
		expect({ html, kind: captured?.kind, type: captured?.type, blockId: captured?.block.id }).toEqual({
			html: '<aside data-tone="warn"><p>주의</p></aside>',
			kind: "block",
			type: "callout",
			blockId: "co1",
		});
	});

	it("RND-EXT-2 내장 블록과 같은 이름으로 컴포넌트를 넘기면 기본 태그 대신 전달한 컴포넌트로 그리며 제목 ID, 미디어, 표 본문을 함께 넘긴다", () => {
		const mediaList: RenderMedia[] = [{ id: ID_A, url: "https://cdn.example/pic.png" }];
		const doc: Doc = {
			blocks: [
				heading("h1", "제목", 2),
				{ id: "i1", type: "image", attrs: { mediaId: ID_A } },
				{ id: "c1", type: "codeBlock", attrs: { language: "ts" }, content: [text("let a = 1;")] },
				{
					id: "t1",
					type: "table",
					attrs: {
						header: true,
						rows: [
							[[text("열")]],
							[[{ type: "text", text: "위험", marks: [{ type: "link", href: "javascript:alert(1)" }] }]],
						],
					},
				},
			],
		};
		const overrides: RenderComponents = {
			heading: ({ headingId, children }) => <div data-heading={headingId}>{children}</div>,
			image: ({ media }) => <div data-img={media?.url} />,
			codeBlock: ({ attrs, children }) => {
				const lang: string | undefined = attrs.language;
				const code: string = children;
				return <div data-code-lang={lang} data-code-text={code} />;
			},
			table: ({ children }) => <table className="custom-table">{children}</table>,
		};

		const html = render({ doc, media: mediaList, components: overrides });

		// RND-EXT-2.1
		expect(html).toContain('<div data-heading="제목">제목</div>');
		// RND-EXT-2.2
		expect(html).toContain('<div data-img="https://cdn.example/pic.png"></div>');
		// RND-EXT-2.3
		expect(html).toContain('<div data-code-lang="ts" data-code-text="let a = 1;"></div>');
		// RND-EXT-2.4
		expect(html).toContain(
			'<table class="custom-table"><thead><tr><th>열</th></tr></thead><tbody><tr><td>위험</td></tr></tbody></table>',
		);
	});

	it("RND-EXT-3 공개 안전 주소 검사 함수는 허용된 스킴만 통과시키고 위험한 값과 비문자열을 거절한다", () => {
		const allowed = ["https://example.com", "http://example.com", "mailto:a@b.com", "/path", "#id"];
		const blocked: unknown[] = ["", null, "javascript:alert(1)", "//evil.example", "/\npath"];

		// RND-EXT-3.1
		expect(allowed.map(isSafeUrl)).toEqual([true, true, true, true, true]);
		// RND-EXT-3.2
		expect(blocked.map(isSafeUrl)).toEqual([false, false, false, false, false]);
	});

	it("RND-EXT-4 등록되지 않은 종류의 블록과 그 안의 각주 참조는 오류를 내지 않고 건너뛴다", () => {
		const doc: Doc = {
			blocks: [
				paragraph("p1", "앞"),
				{
					id: "u1",
					type: "unknownWidget",
					children: [
						{
							id: "p-inner",
							type: "paragraph",
							content: [text("숨김"), { type: "footnoteRef", id: "inside-unknown" }],
						},
					],
				},
				paragraph("p2", "뒤"),
				{ id: "inside-unknown", type: "footnote", content: [text("미등록 안 각주")] },
			],
		};

		const html = render({ doc });

		// RND-EXT-4.1
		expect(html).toBe("<p>앞</p><p>뒤</p>");
		// RND-EXT-4.2
		expect(html).not.toContain("data-monti-footnotes");
	});

	it("RND-EXT-5 `constructor`나 `toString` 같은 이름의 블록은 컴포넌트로 잘못 그리지 않는다", () => {
		const doc: Doc = {
			blocks: [
				{ id: "b1", type: "constructor" },
				{ id: "b2", type: "toString" },
			],
		};

		const html = render({ doc, components: {} });

		// RND-EXT-5.1
		expect(html).toBe("");
	});
});
