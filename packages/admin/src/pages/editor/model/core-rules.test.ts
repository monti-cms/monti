import { validateDoc } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { isSafeUrl } from "../../../shared/lib/safe-url.ts";
import { isPastableBlock } from "./pasted-block.ts";

// 편집기는 저장이 거절할 값을 미리 거르려고 core 규칙의 사본을 둔다. 사본이 core와 달라지면 여기서 깨진다.

const linkDoc = (href: string) => ({
	blocks: [{ id: "p", type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", href }] }] }],
});
const coreAcceptsHref = (href: string) => validateDoc(linkDoc(href)).length === 0;

const HREFS = [
	"https://a.dev",
	"HTTP://a.dev",
	"mailto:a@b.dev",
	"/docs",
	"#top",
	"javascript:alert(1)",
	"JaVaScRiPt:x",
	"data:text/html,x",
	"ftp://a.dev",
	"//evil.dev",
	"/\\evil.dev",
	"/a\tb",
	"/a\u007fb",
	" https://a.dev",
	"",
];

/** `depth`단계까지 인용을 겹친 블록. 가장 안쪽은 문단이다. */
function nested(depth: number, level = 1): Record<string, unknown> {
	if (level === depth) return { id: `b${level}`, type: "paragraph", content: [{ type: "text", text: "x" }] };
	return { id: `b${level}`, type: "quote", children: [nested(depth, level + 1)] };
}
const coreAcceptsBlock = (block: unknown) => validateDoc({ blocks: [block] }).length === 0;

const UUID = "0b9c5a6e-3f1d-4c2a-9e7b-1a2b3c4d5e6f";
const withAttrs = (attrs: Record<string, unknown>) => ({
	id: "m",
	type: "paragraph",
	attrs,
	content: [{ type: "text", text: "x" }],
});

describe("core 규칙 사본", () => {
	it("링크 주소 검사는 core와 같은 주소를 받는다", () => {
		for (const href of HREFS) expect([href, isSafeUrl(href)]).toEqual([href, coreAcceptsHref(href)]);
	});

	it("붙여넣은 블록의 깊이 상한과 미디어 id 규칙은 core와 같다", () => {
		const blocks = [
			nested(32),
			nested(33),
			withAttrs({ mediaId: "x" }),
			withAttrs({ mediaId: UUID }),
			withAttrs({ mediaIds: [UUID, "x"] }),
			withAttrs({ mediaIds: [UUID] }),
		];
		expect(blocks.map((block) => isPastableBlock(block))).toEqual(blocks.map(coreAcceptsBlock));
		expect(blocks.map(coreAcceptsBlock)).toEqual([true, false, false, true, false, true]);
	});
});
