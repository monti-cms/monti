import { describe, expect, it } from "vitest";
import type { Block, Doc } from "../../../data/types.ts";
import { isSafeUrl } from "../../../shared/lib/safe-url.ts";
import { BLOCK_ID_TYPES, renewChildIds } from "./block-ids.ts";
import { docToTiptap, tiptapToDoc } from "./doc-adapter.ts";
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
		const types = (node: TiptapNode): unknown[] => [node.type, ...(node.content ?? []).map(types)];
		expect(empty.map(types)).toEqual([
			["bulletList", ["listItem", ["paragraph"]]],
			["orderedList", ["listItem", ["paragraph"]]],
			["taskList", ["taskItem", ["paragraph"]]],
		]);
	});

	it("편집기를 열 때 변환기가 만드는 빈 문단과 빈 항목에도 겹치지 않는 블록 id를 준다", () => {
		const every: Block[] = [
			paragraph("b-1", "가"),
			{ id: "h-1", type: "heading", attrs: { level: 2 }, content: [text("제목")] },
			{ id: "c-1", type: "codeBlock", content: [text("a")] },
			{ id: "d-1", type: "divider" },
			{ id: "q-1", type: "quote", children: [paragraph("p-2", "인용")] },
			{ id: "ul-1", type: "bulletList", children: [item("li-1", paragraph("p-3", "항목"))] },
			{ id: "ol-1", type: "orderedList", children: [item("li-2", paragraph("p-4", "하나"))] },
			{ id: "cl-1", type: "checklist", children: [item("li-3", paragraph("p-5", "할 일"))] },
			{ id: "img-1", type: "image", attrs: { src: "https://x.dev/a.png", alt: "그림" } },
			{ id: "f-1", type: "file", attrs: { url: "https://x.dev/a.pdf", label: "파일" } },
			{ id: "t-1", type: "table", attrs: { rows: [[[text("칸")]]] } },
			{ id: "call-1", type: "callout", attrs: { tone: "info" } },
			{ id: "p-6", type: "paragraph", content: [text("참조"), { type: "footnoteRef", id: "fn-1" }] },
			{ id: "fn-1", type: "footnote", content: [text("각주")] },
			{ id: "q-2", type: "quote", children: [] },
			{ id: "ul-2", type: "bulletList", children: [item("li-4")] },
			{ id: "cl-2", type: "checklist", children: [item("li-5")] },
			{ id: "ul-3", type: "bulletList", children: [] },
			{ id: "ol-3", type: "orderedList", children: [] },
			{ id: "cl-3", type: "checklist", children: [] },
		];
		const stored = ["b-1", "h-1", "c-1", "d-1", "q-1", "p-2", "ul-1", "li-1", "p-3", "ol-1", "li-2", "p-4"]
			.concat(["cl-1", "li-3", "p-5", "img-1", "f-1", "t-1", "call-1", "p-6", "fn-1", "q-2", "ul-2", "li-4"])
			.concat(["cl-2", "li-5", "ul-3", "ol-3", "cl-3"]);
		const idsOf = (nodes: readonly TiptapNode[] = []): unknown[] =>
			nodes.flatMap((node) => [
				...(BLOCK_ID_TYPES.has(node.type) ? [node.attrs?.blockId] : []),
				...idsOf(node.content),
			]);
		for (const doc of [{ blocks: [] }, { blocks: every }]) {
			const ids = idsOf(docToTiptap(doc).content);
			expect(ids.every((id) => typeof id === "string" && id !== "")).toBe(true);
			expect(new Set(ids).size).toBe(ids.length);
			if (doc.blocks.length > 0) expect(stored.filter((id) => !ids.includes(id))).toEqual([]);
		}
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

	it("주소도 `entryId`도 없는 링크는 그대로 저장하고, 위험한 주소의 링크는 `entryId`가 있어도 뺀다", () => {
		const linked = (id: string, mark: Record<string, unknown>): Block =>
			({ id, type: "paragraph", content: [{ type: "text", text: "글", marks: [mark] }] }) as Block;
		const bare = linked("p-1", { type: "link" });
		const unsafe = linked("p-2", { type: "link", href: "javascript:x", entryId: "e-1" });
		expect(tiptapToDoc(docToTiptap({ blocks: [bare, unsafe] })).blocks).toEqual([bare, paragraph("p-2", "글")]);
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

	it("회귀: 저장된 안전한 링크는 원형 보존 마크가 아니라 고칠 수 있는 링크로 연다", () => {
		const href = "https://x.dev/a";
		const [node] = opened({
			...paragraph("p-1", ""),
			content: [{ type: "text", text: "글", marks: [{ type: "link", href }] }],
		});
		expect(node?.content?.[0]?.marks).toEqual([{ type: "link", attrs: { href } }]);
	});

	it("회귀: 시작 번호를 적은 번호 목록은 그 번호로 열고, 적지 않은 목록은 편집기 기본값 1이 붙어도 적지 않은 채 저장한다", () => {
		const numbered = list("orderedList", item("i-1", paragraph("p-1", "하나")));
		const [five] = opened({ ...numbered, attrs: { start: 5 } });
		expect(five?.attrs).toEqual({ blockId: "list", start: 5 });
		const content = opened(numbered).map((node) => ({ ...node, attrs: { ...node.attrs, start: 1 } }));
		expect(tiptapToDoc({ type: "doc", content }).blocks).toEqual([numbered]);
	});

	it("회귀: id가 없거나 겹친 블록은 목록 항목이나 원형 보존 블록 안쪽에서 이미 쓰는 id를 피해 새 id를 받는다", () => {
		const block = (value: string, blockId?: string): TiptapNode => ({
			type: "paragraph",
			attrs: { blockId },
			content: [text(value)],
		});
		// 새 id는 앞에서부터 `b-1`, `b-2`처럼 매겨지므로, 안쪽 id가 그 자리를 먼저 쓰고 있게 둔다.
		const inner = item("i-1", paragraph("b-1", "안쪽 하나"), paragraph("b-3", "안쪽 둘"));
		const deep: Block[] = [list("bulletList", inner), { id: "call", type: "callout", children: [inner] }];
		for (const kept of deep) {
			const content = [block("새 글"), block("원래", "dup"), block("복제", "dup"), ...opened(kept)];
			const { blocks } = tiptapToDoc({ type: "doc", content });
			const ids = blocks.slice(0, 3).map(({ id }) => id);
			expect(blocks[3]).toEqual(kept);
			expect(ids[1]).toBe("dup");
			expect(new Set([...ids, "i-1", "b-1", "b-3", kept.id]).size).toBe(7);
		}
	});

	/** 열었다가 고치지 않고 저장한 블록. */
	const reopened = (...blocks: Block[]) => tiptapToDoc(docToTiptap({ blocks })).blocks;

	it("회귀: 편집기가 모르는 속성은 어떤 블록에서도 저장할 때 그대로 남는다", () => {
		const extra = { tone: "info", deep: { a: [1] } };
		const rows = [[[text("칸")], [text("둘")]]];
		const blocks: Block[] = [
			{ id: "c-1", type: "codeBlock", attrs: { language: "ts", ...extra }, content: [text("a")] },
			{ id: "d-1", type: "divider", attrs: extra },
			{ id: "q-1", type: "quote", attrs: extra, children: [paragraph("p-1", "인용")] },
			{
				...list("checklist", { ...item("i-1", paragraph("p-2", "할 일")), attrs: { checked: false, ...extra } }),
				attrs: extra,
			},
			{ id: "t-1", type: "table", attrs: { rows, header: false, colWidths: [40, 60], ...extra } },
			{ id: "t-2", type: "table", attrs: { rows } },
			{ id: "m-1", type: "image", attrs: { src: "https://x.dev/a.png", widthPercent: 50, ...extra } },
			{ id: "f-0", type: "file" },
			{ id: "fn-1", type: "footnote", attrs: extra, content: [text("각주")] },
		];
		expect(reopened(...blocks)).toEqual(blocks);
	});

	it("회귀: 글이 없는 코드 블록과 각주, 값이 없는 문서도 열고 저장할 수 있다", () => {
		const blocks: Block[] = [
			{ id: "c-1", type: "codeBlock", content: [] },
			{ id: "fn-1", type: "footnote", content: [] },
		];
		expect([opened(...blocks).map((node) => [node.type, node.content?.length ?? 0]), reopened(...blocks)]).toEqual([
			[
				["codeBlock", 0],
				["footnoteSection", 1],
			],
			blocks,
		]);
		expect(opened({ id: "c-1", type: "codeBlock" }, { id: "fn-1", type: "footnote" })).toEqual(opened(...blocks));
		expect([docToTiptap(undefined).content.map((node) => node.type), tiptapToDoc(undefined).blocks]).toEqual([
			["paragraph"],
			[{ id: "b-1", type: "paragraph", content: [] }],
		]);
	});

	it("회귀: 본문 사이에 흩어진 각주는 번호순으로 모아 열고, 저장하면 원래 자리와 차례로 돌아간다", () => {
		const note = (id: string): Block => ({ id, type: "footnote", content: [text(id)] });
		const refs = (id: string, ...notes: string[]): Block => ({
			id,
			type: "paragraph",
			content: notes.map((each) => ({ type: "footnoteRef", id: each })),
		});
		const blocks = [
			note("fn-0"),
			refs("p-1", "fn-3", "fn-1"),
			note("fn-1"),
			note("fn-2"),
			{ id: "h-1", type: "heading", attrs: { level: 2 }, content: refs("", "fn-4").content } as Block,
			note("fn-3"),
			note("fn-4"),
		];
		const section = docToTiptap({ blocks }).content.at(-1);
		expect(section?.content?.map((node) => node.attrs?.blockId)).toEqual(["fn-3", "fn-1", "fn-4", "fn-0", "fn-2"]);
		expect(reopened(...blocks)).toEqual(blocks);
	});

	it("회귀: 앞 블록을 지운 각주와 새로 만든 각주는 맨 뒤로 간다", () => {
		const content = opened(
			paragraph("p-1", "앞"),
			{ id: "fn-1", type: "footnote", content: [text("하나")] },
			paragraph("p-2", "뒤"),
		);
		const section = content.at(-1);
		const added: TiptapNode = { type: "footnote", attrs: { blockId: "fn-2" }, content: [text("둘")] };
		const edited = [content[1], { ...section, content: [...(section?.content ?? []), added] }] as TiptapNode[];
		expect(tiptapToDoc({ type: "doc", content: edited }).blocks.map(({ id }) => id)).toEqual(["p-2", "fn-1", "fn-2"]);
	});

	it("회귀: 모르는 마크와 추가 속성이 붙은 마크는 그대로 남고, 마크가 아닌 값은 버린다", () => {
		const marked = (...marks: unknown[]): Block =>
			({ id: "p-1", type: "paragraph", content: [{ type: "text", text: "글", marks }] }) as Block;
		const kept = marked({ type: "bold" }, { type: "bold", weight: 600 }, { type: "highlight", color: "red" });
		expect(reopened(kept)).toEqual([kept]);
		expect(opened(kept)[0]?.content?.[0]?.marks?.map((mark) => mark.type)).toEqual([
			"bold",
			"montiRawMark",
			"montiRawMark",
		]);
		const simple = ["bold", "italic", "underline", "strike", "code", "sup", "sub"].map((type) => ({ type }));
		expect(opened(marked(...simple))[0]?.content?.[0]?.marks).toEqual(simple);
		const raws = [null, "bold", {}, { type: "" }, { type: 3 }];
		expect(raws.map((raw) => savedMarks({ type: "montiRawMark", attrs: { raw } }))).toEqual(raws.map(() => undefined));
		expect(savedMarks({ type: "모르는 마크" }, { type: "italic" })).toEqual([{ type: "italic" }]);
	});

	it("회귀: 칸 모양이 하나라도 어긋난 표는 고치지 않고 원형 그대로 보존한다", () => {
		const cell = [text("칸")];
		const broken = [
			undefined,
			[],
			[[]],
			["행"],
			[[cell, cell], [cell]],
			[[cell, "칸"]],
			[[[null]]],
			[[[{ type: "text" }]]],
			[[[{ type: "footnoteRef" }]]],
			[[[text("앞"), { type: "모름" }]]],
		];
		const tables = broken.map((rows, index): Block => ({ id: `t-${index}`, type: "table", attrs: { rows } }));
		expect(opened(...tables).map((node) => node.type)).toEqual(tables.map(() => "montiRawBlock"));
		const fine: Block = {
			id: "t",
			type: "table",
			attrs: { rows: [[[{ type: "hardBreak" }, { type: "footnoteRef", id: "x" }]]] },
		};
		expect(opened(fine)[0]?.type).toBe("table");
	});

	it("회귀: 맨 뒤 각주는 본문 끝에 글을 덧붙여도 맨 뒤에 남고, 번호와 다른 차례로 저장된 각주도 원래 차례를 지킨다", () => {
		const note = (id: string): Block => ({ id, type: "footnote", content: [text(id)] });
		const body: Block = {
			id: "p-1",
			type: "paragraph",
			content: [
				{ type: "footnoteRef", id: "fn-2" },
				{ type: "footnoteRef", id: "fn-1" },
			],
		};
		const blocks = [body, note("fn-1"), note("fn-2")];
		expect(reopened(...blocks)).toEqual(blocks);
		expect(reopened(...blocks, paragraph("p-2", "뒤"))).toEqual([...blocks, paragraph("p-2", "뒤")]);
		const [first, section] = opened(...blocks);
		const [added] = opened(paragraph("p-2", "덧붙임"));
		const content = [first, added, section] as TiptapNode[];
		expect(tiptapToDoc({ type: "doc", content }).blocks.map(({ id }) => id)).toEqual(["p-1", "p-2", "fn-1", "fn-2"]);
		const fresh = ["fn-3", "fn-4"].map((blockId): TiptapNode => ({ type: "footnote", attrs: { blockId } }));
		const typed = [first, { ...section, content: [...fresh, ...(section?.content ?? [])] }] as TiptapNode[];
		expect(tiptapToDoc({ type: "doc", content: typed }).blocks.map(({ id }) => id)).toEqual([
			"p-1",
			"fn-1",
			"fn-2",
			"fn-3",
			"fn-4",
		]);
	});

	it("회귀: 편집기가 담지 못하는 빈 글은 빼고 열고, 코드 블록의 각주 표시는 글에 남기지 않는다", () => {
		expect(opened(paragraph("p-1", ""))).toEqual([{ type: "paragraph", attrs: { blockId: "p-1" } }]);
		const code: Block = {
			id: "c-1",
			type: "codeBlock",
			content: [text("a"), { type: "footnoteRef", id: "x" }, text("b")],
		};
		expect(reopened(code)[0]?.content).toEqual([text("ab")]);
	});

	it("회귀: 비어 있는 블록 id는 새 id로, 비운 코드 언어는 없는 값으로 저장하고, 모르는 노드는 본문에 넣지 않는다", () => {
		const raw: Block = { id: "call", type: "callout" };
		const content: TiptapNode[] = [
			{ type: "paragraph", attrs: { blockId: "" } },
			{ type: "codeBlock", attrs: { blockId: "c-1", language: "" } },
			{ type: "모르는 노드", attrs: { blockId: "x" } },
			{ type: "montiRawBlock", attrs: { blockId: "", raw } },
		];
		const { blocks } = tiptapToDoc({ type: "doc", content });
		expect(blocks.slice(1)).toEqual([{ id: "c-1", type: "codeBlock", content: [] }, raw]);
		expect(blocks[0]?.id).toMatch(/^b-\d+$/);
	});

	it("회귀: 시작 번호 1을 적어 둔 번호 목록은 적어 둔 채로 저장하고, 구분선은 고칠 수 있는 구분선으로 연다", () => {
		const numbered = { ...list("orderedList", item("i-1", paragraph("p-1", "하나"))), attrs: { start: 1 } };
		expect(reopened(numbered)).toEqual([numbered]);
		expect(opened({ id: "d-1", type: "divider" })).toEqual([{ type: "horizontalRule", attrs: { blockId: "d-1" } }]);
	});
});
