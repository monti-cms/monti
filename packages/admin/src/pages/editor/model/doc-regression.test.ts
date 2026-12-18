import { describe, expect, it } from "vitest";
import type { Block, Doc } from "../../../data/types.ts";
import { renewChildIds } from "./block-ids.ts";
import { docToTiptap, tiptapToDoc } from "./doc-adapter.ts";
import { isSafeUrl } from "./editor-model.ts";
import type { TiptapMark, TiptapNode } from "./tiptap-json.ts";

const text = (value: string) => ({ type: "text" as const, text: value });
const paragraph = (id: string, value: string): Block => ({ id, type: "paragraph", content: [text(value)] });
const list = (type: string, ...children: Block[]): Block => ({ id: "list", type, children });
const item = (id: string, ...children: Block[]): Block => ({ id, type: "listItem", children });
const opened = (...blocks: Block[]) => docToTiptap({ blocks }).content;

/** 글자 하나에 `marks`를 걸어 저장할 모양으로 바꾼다. */
function savedMarks(...marks: TiptapMark[]) {
	const { blocks } = tiptapToDoc({
		type: "doc",
		content: [{ type: "paragraph", content: [{ type: "text", text: "글", marks }] }],
	});
	const [inline] = blocks[0]?.content ?? [];
	return inline?.type === "text" ? inline.marks : undefined;
}

describe("본문 변환 회귀", () => {
	it("코드 블록에 저장된 줄바꿈(hardBreak)을 잃지 않는다", () => {
		const source: Doc = {
			blocks: [{ id: "c-1", type: "codeBlock", content: [text("a"), { type: "hardBreak" }, text("b")] }],
		};
		expect(tiptapToDoc(docToTiptap(source)).blocks[0]?.content).toEqual([text("a\nb")]);
	});

	it("항목이 없는 목록은 빈 항목 하나를 담은 목록으로 연다", () => {
		const empty = ["bulletList", "orderedList", "checklist"].flatMap((type) => opened(list(type)));
		expect(empty.map((node) => [node.type, node.content?.map((each) => [each.type, each.content])])).toEqual([
			["bulletList", [["listItem", [{ type: "paragraph" }]]]],
			["orderedList", [["listItem", [{ type: "paragraph" }]]]],
			["taskList", [["taskItem", [{ type: "paragraph" }]]]],
		]);
	});

	it("첫 블록이 문단이 아닌 항목이 있는 목록은 원형 그대로 보존한다", () => {
		const firsts: Block[] = [
			{ id: "c-1", type: "codeBlock", content: [text("a")] },
			{ id: "h-1", type: "heading", attrs: { level: 2 }, content: [text("a")] },
		];
		const sources = ["bulletList", "orderedList", "checklist"].flatMap((type) =>
			firsts.map((first) => list(type, item("i-1", paragraph("p-1", "앞")), item("i-2", first))),
		);
		const nodes = sources.flatMap((source) => opened(source));
		expect(nodes.map((node) => node.type)).toEqual(sources.map(() => "montiRawBlock"));
		expect(nodes.flatMap((node) => tiptapToDoc({ type: "doc", content: [node] }).blocks)).toEqual(sources);
	});

	it("안쪽 목록만 보존이 필요하면 바깥 목록은 그대로 고칠 수 있다", () => {
		const inner: Block = { id: "in", type: "bulletList", children: [item("i-2", { id: "d-1", type: "divider" })] };
		const [outer] = opened(list("bulletList", item("i-1", paragraph("p-1", "앞"), inner)));
		expect([outer?.type, outer?.content?.[0]?.content?.map((node) => node.type)]).toEqual([
			"bulletList",
			["paragraph", "montiRawBlock"],
		]);
	});

	it("목록 밖에 놓인 목록 항목은 원형 그대로 보존한다", () => {
		expect(opened(item("i-1", paragraph("p-1", "앞"))).map((node) => node.type)).toEqual(["montiRawBlock"]);
	});

	it("앞뒤 공백이 붙은 링크 주소는 다듬어 저장하고, 다듬어도 위험하면 링크를 뺀다", () => {
		const padded = " https://x.dev/a\n";
		const saved = [
			savedMarks({ type: "link", attrs: { href: padded } }),
			savedMarks({ type: "montiRawMark", attrs: { raw: { type: "link", href: padded, title: "설명" } } }),
		];
		expect(saved).toEqual([
			[{ type: "link", href: "https://x.dev/a" }],
			[{ type: "link", href: "https://x.dev/a", title: "설명" }],
		]);
		const hrefs = saved.flat().map((mark) => String(mark && "href" in mark ? mark.href : ""));
		expect(hrefs.every(isSafeUrl)).toBe(true);
		expect(savedMarks({ type: "link", attrs: { href: " https://x.dev/a\tb" } })).toBeUndefined();
	});

	it("주소가 없는 링크(사이트가 다시 정의한 링크)는 속성 그대로 저장하고, 위험한 주소의 링크는 지금처럼 뺀다", () => {
		const linked = (id: string, mark: Record<string, unknown>): Block =>
			({ id, type: "paragraph", content: [{ type: "text", text: "글", marks: [mark] }] }) as Block;
		const kept = [linked("p-1", { type: "link", entryId: "e-1" }), linked("p-2", { type: "link" })];
		const unsafe = linked("p-3", { type: "link", href: "javascript:x", entryId: "e-1" });
		expect(tiptapToDoc(docToTiptap({ blocks: [...kept, unsafe] })).blocks).toEqual([...kept, paragraph("p-3", "글")]);
	});

	it("글 블록의 정렬은 편집기 속성으로 열고, 쓸 수 없는 정렬 값은 지우지 않고 그대로 저장한다", () => {
		const blocks: Block[] = [
			{ ...paragraph("p-1", "가"), attrs: { align: "center", tone: "info" } },
			{ ...paragraph("h-1", "나"), type: "heading", attrs: { level: 3, align: "right" } },
			{ id: "q-1", type: "quote", attrs: { align: "left" }, children: [paragraph("p-2", "다")] },
			{ ...paragraph("p-3", "라"), attrs: { align: "justify" } },
		];
		expect(opened(...blocks).map((node) => node.attrs?.align)).toEqual(["center", "right", "left", undefined]);
		expect(tiptapToDoc(docToTiptap({ blocks })).blocks).toEqual(blocks);
	});

	it("원형 보존 블록의 안쪽 id를 새로 받아도 각주 참조 id는 그대로다", () => {
		const raw = list(
			"bulletList",
			item("i-1", { id: "p-1", type: "paragraph", content: [text("앞"), { type: "footnoteRef", id: "fn-1" }] }),
			item("i-2", { id: "c-1", type: "codeBlock", content: [text("a")] }),
		);
		let count = 0;
		const renewed = renewChildIds(raw, () => `n-${++count}`);
		const ids = (block: Block): string[] => (block.children ?? []).flatMap((child) => [child.id, ...ids(child)]);
		expect([renewed.id, ids(renewed).sort(), renewed.children?.[0]?.children?.[0]?.content?.[1]]).toEqual([
			"list",
			["n-1", "n-2", "n-3", "n-4"],
			{ type: "footnoteRef", id: "fn-1" },
		]);
	});

	it("복제해 새 id를 받은 원형 보존 블록은 그 id로 저장한다", () => {
		const raw: Block = { id: "call", type: "callout", attrs: { tone: "info" } };
		const node = (blockId: string): TiptapNode => ({ type: "montiRawBlock", attrs: { blockId, raw } });
		expect(tiptapToDoc({ type: "doc", content: [node("call"), node("fresh")] }).blocks).toEqual([
			raw,
			{ ...raw, id: "fresh" },
		]);
	});
});
