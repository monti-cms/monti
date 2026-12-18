import { getSchema } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import type { Block } from "../../../../data/types.ts";
import { ko } from "../../../../shared/i18n/ko.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { createEditorExtensions } from "./extensions.ts";

type Inline = NonNullable<Block["content"]>[number];
const marked = (type: string, extra: Record<string, unknown> = {}) =>
	({ type: "text", text: type, marks: [{ type, ...extra }] }) as Inline;
const p = (id: string, ...content: Inline[]): Block => ({ id, type: "paragraph", content });
const li = (id: string, ...children: Block[]): Block => ({ id, type: "listItem", children });
const list = (id: string, type: string, ...children: Block[]): Block => ({ id, type, children });

const every: Block[] = [
	p("p-1", ...["bold", "italic", "underline", "strike", "code", "sup", "sub"].map((type) => marked(type))),
	p("p-2", marked("link", { href: "https://x.dev" }), marked("link", { entryId: "e-1" }), { type: "hardBreak" }),
	p("p-3", { type: "text", text: "참조" }, { type: "footnoteRef", id: "fn-1" }),
	{ id: "h-1", type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "제목" }] },
	{ id: "c-1", type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "a" }] },
	{ id: "d-1", type: "divider" },
	list("q-1", "quote", p("p-4")),
	list("ul-1", "bulletList", li("li-1", p("p-5"))),
	{ ...list("ol-1", "orderedList", li("li-2", p("p-6"))), attrs: { start: 3 } },
	list("cl-1", "checklist", { ...li("li-3", p("p-7")), attrs: { checked: true } }),
	{ id: "img-1", type: "image", attrs: { src: "https://x.dev/a.png", alt: "그림", align: "center" } },
	{ id: "f-1", type: "file", attrs: { url: "https://x.dev/a.pdf", label: "파일" } },
	{ id: "t-1", type: "table", attrs: { header: true, rows: [[[{ type: "text", text: "칸" }], []]] } },
	{ id: "call-1", type: "callout", attrs: { tone: "info" } },
	{ id: "fn-1", type: "footnote", content: [{ type: "text", text: "각주" }] },
];
const empties: Block[] = [list("q-2", "quote"), list("ul-2", "bulletList", li("li-4")), list("cl-2", "checklist")];
const rawList = list("ul-3", "bulletList", li("li-5", { id: "c-2", type: "codeBlock", content: [] }));

describe("본문 편집기 스키마", () => {
	it("회귀: 변환기가 여는 문서는 편집기 스키마 검사를 통과한다", () => {
		const schema = getSchema(createEditorExtensions(ko));
		for (const blocks of [every, [], empties, [rawList]]) {
			expect(() => schema.nodeFromJSON(docToTiptap({ blocks })).check()).not.toThrow();
		}
	});
});
