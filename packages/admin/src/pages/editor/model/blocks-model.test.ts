import { describe, expect, it } from "vitest";
import type { Block, Doc } from "../../../data/types.ts";
import { mergeMediaIds, resolveMediaUrl, safePastedImageUrl } from "../../../entities/media/model/media-refs.ts";
import { docToTiptap, tiptapToDoc } from "./doc-adapter.ts";
import { numberFootnotes } from "./footnotes.ts";

const MEDIA_ID = "00000003-0000-4000-8000-000000000001";
const text = (value: string) => ({ type: "text" as const, text: value });
const ref = (id: string) => ({ type: "footnoteRef" as const, id });
const paragraph = (id: string, ...content: NonNullable<Block["content"]>): Block => ({
	id,
	type: "paragraph",
	content,
});

describe("pages/editor 확장 블록 순수 모델", () => {
	it("ADM-BLK-27 확장 블록 5종이 편집용 TipTap 노드로 변환되고 새 속성(align·decorative·widthPercent·colWidths)과 기존 id를 유지한다", () => {
		const item = (id: string, attrs?: Record<string, unknown>): Block => ({
			id,
			type: "listItem",
			...(attrs ? { attrs } : {}),
			children: [paragraph(`${id}-p`, text("할 일"))],
		});
		const docWith = (openItem: Block): Doc => ({
			blocks: [
				{ id: "chk", type: "checklist", children: [item("done", { checked: true, due: "월" }), openItem] },
				{
					id: "img",
					type: "image",
					attrs: {
						mediaId: MEDIA_ID,
						alt: "",
						decorative: true,
						caption: "첫 화면",
						align: "right",
						widthPercent: 60,
						credit: "강가 사진관",
					},
				},
				{ id: "fn-late", type: "footnote", content: [text("나중 각주")] },
				{ id: "file", type: "file", attrs: { mediaId: MEDIA_ID, label: "안내서" } },
				{
					id: "tbl",
					type: "table",
					attrs: {
						header: false,
						colWidths: [40, 60],
						rows: [
							[[{ ...text("굵게"), marks: [{ type: "bold" }] }, ref("fn-first")], [text("값")]],
							[[], [text("둘"), { type: "hardBreak" }, text("줄")]],
						],
					},
				},
				paragraph("p", ref("fn-late")),
				{ id: "fn-first", type: "footnote", content: [{ ...text("먼저"), marks: [{ type: "italic" }] }] },
				{ id: "call", type: "callout", attrs: { tone: "info" }, content: [text("안내")] },
			],
		});
		const source = docWith(item("open"));
		const tiptap = docToTiptap(source);
		// ADM-BLK-27.1
		expect(tiptap.content.map((node) => node.type)).toEqual([
			"taskList",
			"image",
			"file",
			"table",
			"paragraph",
			"montiRawBlock",
			"footnoteSection",
		]);
		// ADM-BLK-27.2
		expect(tiptapToDoc(tiptap)).toEqual(docWith(item("open", { checked: false })));
	});

	it("ADM-BLK-28 각주 번호 계산이 본문·인용·표 셀의 첫 참조 순서대로 번호를 매기고 코드·각주·미등록 블록 안 참조를 무시한다", () => {
		const { numbers, unreferenced } = numberFootnotes({
			blocks: [
				{ id: "code", type: "codeBlock", content: [ref("fn-code")] },
				{ id: "call", type: "callout", content: [ref("fn-nested")] },
				{ id: "quote", type: "quote", children: [paragraph("quote-p", ref("fn-a"))] },
				{ id: "table", type: "table", attrs: { rows: [[[ref("fn-b")], [ref("fn-a")]]] } },
				paragraph("p", ref("fn-missing")),
				{ id: "fn-b", type: "footnote", content: [text("비")] },
				{ id: "fn-a", type: "footnote", content: [text("가"), ref("fn-nested")] },
				{ id: "fn-code", type: "footnote", content: [text("코드")] },
				{ id: "fn-nested", type: "footnote", content: [text("중첩")] },
			],
		});
		// ADM-BLK-28.1
		expect([numbers.get("fn-a"), numbers.get("fn-b")]).toEqual([1, 2]);
		// ADM-BLK-28.2
		expect({ numbered: [...numbers.keys()], unreferenced }).toEqual({
			numbered: ["fn-a", "fn-b"],
			unreferenced: ["fn-code", "fn-nested"],
		});
	});

	it("ADM-BLK-29 다건 미디어 병합 함수가 기존 순서를 유지하면서 중복 ID를 제외한다", () => {
		// ADM-BLK-29.1
		expect(mergeMediaIds(["m-1", "m-2"], ["m-2", "m-3", "m-1", "m-3"])).toEqual(["m-1", "m-2", "m-3"]);
	});

	it("ADM-BLK-30 미디어 주소 해석이 안전한 주소를 반환하고 위험한 미디어 주소일 때 안전한 직접 주소로 폴백한다", () => {
		// ADM-BLK-30.1
		expect([
			resolveMediaUrl({ url: "https://cdn.dev/media.png" }, "https://cdn.dev/safe.png"),
			resolveMediaUrl({ url: "javascript:alert(1)" }, "https://cdn.dev/safe.png"),
			resolveMediaUrl(null, "/media/safe.png"),
		]).toEqual(["https://cdn.dev/media.png", "https://cdn.dev/safe.png", "/media/safe.png"]);
		const unsafe = [
			"javascript:alert(1)",
			"data:image/svg+xml,<svg/>",
			"//evil.dev/a.png",
			"/\\evil.dev/a.png",
			"\u0001https://cdn.dev/a.png",
			"https://cdn.dev/a.png\n",
			"/\t/evil.dev/a.png",
		];
		// ADM-BLK-30.2
		expect(unsafe.filter((url) => resolveMediaUrl({ url }, url) !== undefined)).toEqual([]);
	});

	it("ADM-BLK-31 비정상 표 블록은 데이터를 변형하지 않고 원형 그대로 보존한다", () => {
		const source: Doc = {
			blocks: [
				{ id: "empty", type: "table", attrs: { header: true, rows: [] } },
				{ id: "broken", type: "table", attrs: { rows: [null, [[text("가")], "셀 아님"], [[text("나")]]] } },
			],
		};
		const tiptap = docToTiptap(source);
		// ADM-BLK-31.1
		expect({ types: tiptap.content.map((node) => node.type), doc: tiptapToDoc(tiptap) }).toEqual({
			types: ["montiRawBlock", "montiRawBlock"],
			doc: source,
		});
	});

	it("ADM-BLK-32 표 셀 위험 링크, 각주 본문 중첩 참조, 붙여넣은 HTML 위험 이미지 주소를 걸러낸다", () => {
		const link = { type: "link", attrs: { href: "javascript:alert(1)" } };
		const { blocks } = tiptapToDoc({
			type: "doc",
			content: [
				{
					type: "table",
					attrs: { blockId: "tbl" },
					content: [
						{
							type: "tableRow",
							content: [{ type: "tableCell", content: [{ type: "text", text: "눌러 보세요", marks: [link] }] }],
						},
					],
				},
				{
					type: "footnoteSection",
					content: [
						{
							type: "footnote",
							attrs: { blockId: "fn-1" },
							content: [
								{ type: "text", text: "출처" },
								{ type: "montiFootnoteRef", attrs: { id: "fn-1" } },
							],
						},
					],
				},
			],
		});
		// ADM-BLK-32.1
		expect(blocks).toEqual([
			{ id: "tbl", type: "table", attrs: { rows: [[[text("눌러 보세요")]]] } },
			{ id: "fn-1", type: "footnote", content: [text("출처")] },
		]);
		// ADM-BLK-32.2
		expect(
			["data:image/svg+xml,<svg/>", "javascript:alert(1)", "https://cdn.dev/ok.png"].map(safePastedImageUrl),
		).toEqual([undefined, undefined, "https://cdn.dev/ok.png"]);
	});

	it("회귀: 목록 · 번호 목록 · 할 일 · 제목 안의 각주 참조도 읽는 차례로 번호를 받는다", () => {
		const names = ["bulletList", "orderedList", "checklist"];
		const lists = names.map((type) => ({
			id: type,
			type,
			children: [{ id: `${type}-i`, type: "listItem", children: [paragraph(`${type}-p`, ref(`fn-${type}`))] }],
		}));
		const heading = { id: "h", type: "heading", attrs: { level: 2 }, content: [ref("fn-h")] };
		const notes = ["fn-h", ...names.map((type) => `fn-${type}`)].map((id) => ({ id, type: "footnote", content: [] }));
		const { numbers, unreferenced } = numberFootnotes({ blocks: [...lists, heading, ...notes] });
		expect([[...numbers.keys()], unreferenced]).toEqual([
			["fn-bulletList", "fn-orderedList", "fn-checklist", "fn-h"],
			[],
		]);
	});
});
