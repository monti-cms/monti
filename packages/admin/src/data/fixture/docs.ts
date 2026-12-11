import type { Block, Doc } from "@monti-cms/core";

// fixture의 본문(core `Doc`): render가 바로 그린다.

let next = 0;
function blockId(): string {
	next += 1;
	return `b${next.toString(36)}`;
}

const text = (value: string, marks?: { type: string; [attr: string]: unknown }[]) =>
	marks === undefined ? { type: "text" as const, text: value } : { type: "text" as const, text: value, marks };

const paragraph = (...content: NonNullable<Block["content"]>): Block => ({
	id: blockId(),
	type: "paragraph",
	content,
});
const heading = (level: number, value: string): Block => ({
	id: blockId(),
	type: "heading",
	attrs: { level },
	content: [text(value)],
});

/** 짧은 본문: 문단 둘. */
export function shortDoc(title: string): Doc {
	return {
		blocks: [
			paragraph(text(`${title}에 대해 적은 글입니다.`)),
			paragraph(text("두 번째 문단은 "), text("굵게", [{ type: "bold" }]), text(" 쓴 말을 담습니다.")),
		],
	};
}

/** 본문 블록과 마크를 거의 다 쓰는 본문(render 스토리 · 테스트). `mediaId`는 그림 블록이 가리키는 미디어. */
export function richDoc(mediaId: string): Doc {
	return {
		blocks: [
			heading(2, "들어가며"),
			paragraph(
				text("Monti는 "),
				text("글", [{ type: "bold" }]),
				text("과 "),
				text("미디어", [{ type: "italic" }]),
				text("를 다루는 CMS입니다. 자세한 내용은 "),
				text("문서", [{ type: "link", href: "https://example.dev/docs" }]),
				text("를 보세요. 코드는 "),
				text("monti.config.ts", [{ type: "code" }]),
				text("에 둡니다."),
				{ type: "footnoteRef", id: "fn1" },
			),
			{ id: blockId(), type: "image", attrs: { mediaId, alt: "표지 그림", caption: "그림의 캡션" } },
			heading(3, "목록"),
			{
				id: blockId(),
				type: "bulletList",
				children: [
					{ id: blockId(), type: "listItem", children: [paragraph(text("첫째 항목"))] },
					{ id: blockId(), type: "listItem", children: [paragraph(text("둘째 항목"))] },
				],
			},
			{
				id: blockId(),
				type: "orderedList",
				children: [
					{ id: blockId(), type: "listItem", children: [paragraph(text("하나"))] },
					{ id: blockId(), type: "listItem", children: [paragraph(text("둘"))] },
				],
			},
			{ id: blockId(), type: "quote", children: [paragraph(text("인용한 말은 이렇게 보입니다."))] },
			{ id: blockId(), type: "codeBlock", attrs: { language: "ts" }, content: [text('const site = "example.dev";')] },
			{ id: blockId(), type: "divider" },
			{
				id: blockId(),
				type: "table",
				attrs: {
					header: true,
					rows: [
						[[text("이름")], [text("값")]],
						[[text("언어")], [text("4개")]],
					],
				},
			},
			{ id: "fn1", type: "footnote", children: [paragraph(text("각주의 말입니다."))] },
		],
	};
}
