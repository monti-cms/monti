import type { BlockDefinition } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import { badge, callout, math, siteBlocks, tabs } from "../../../fixtures/custom-blocks.ts";
import { blockDefinitions, blockRegistry } from "./block-registry.ts";
import { docToTiptap, tiptapToDoc } from "./doc-adapter.ts";
import { isPastableBlock } from "./pasted-block.ts";
import type { TiptapNode } from "./tiptap-json.ts";
import { attrFields, changeAttrs, initialAttrs } from "./zod-attrs.ts";

const UUID = "0b9c5a6e-3f1d-4c2a-9e7b-1a2b3c4d5e6f";
const OTHER = "1b9c5a6e-3f1d-4c2a-9e7b-1a2b3c4d5e6f";
const REASONS = { required: "값을 입력해 주세요", invalid: "쓸 수 없는 값이에요" };

const p = (id: string, text = "글"): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });

/** `depth`단계까지 `callout`을 겹친 블록. */
const nested = (depth: number, level = 1): Block => ({
	id: `c-${level}`,
	type: "callout",
	children: level === depth ? [] : [nested(depth, level + 1)],
});

const typesIn = (nodes: readonly TiptapNode[] | undefined): string[] =>
	(nodes ?? []).flatMap((node) => [node.type, ...typesIn(node.content)]);

const roundTrip = (blocks: Block[], definitions: readonly BlockDefinition[]) => {
	const json = docToTiptap({ blocks }, blockRegistry(definitions));
	return { nodes: json.content, blocks: tiptapToDoc(json).blocks };
};

describe("맞춤 블록 속성", () => {
	it("ADM-CBL-9 Zod 속성 스키마에서 편집 폼 필드 · 초기 기본 속성 · 삽입 가능 여부를 추출한다", () => {
		const mixed: BlockDefinition = {
			type: "mixed",
			holds: "blocks",
			attrs: z
				.object({
					tone: z.enum(["info", "warning"]),
					size: z.enum(["s", "l"]).default("s"),
					open: z.boolean().optional(),
					count: z.number().nullable(),
					title: z.string().readonly(),
					note: z.string().optional().nullable().readonly(),
					layout: z.object({ gap: z.number() }).optional(),
				})
				.refine(() => true),
		};
		const complex: BlockDefinition = {
			type: "complex",
			holds: "nothing",
			attrs: z.object({ layout: z.object({ gap: z.number() }), title: z.string() }),
		};
		// ADM-CBL-9.1
		expect(
			attrFields(mixed).map(({ name, kind, required, options }) => [name, kind, required, ...(options ?? [])]),
		).toEqual([
			["tone", "enum", true, "info", "warning"],
			["size", "enum", false, "s", "l"],
			["open", "boolean", false],
			["count", "number", true],
			["title", "string", true],
			["note", "string", false],
		]);
		// ADM-CBL-9.1
		expect(attrFields(math)).toMatchObject([{ name: "source", kind: "string", required: true, multiline: true }]);
		// ADM-CBL-9.2
		expect([math, badge, complex, mixed].map((definition) => initialAttrs(definition))).toEqual([
			{ status: "ready", attrs: { source: "" } },
			{ status: "needs-input", attrs: { title: "" } },
			{ status: "unsupported", attrs: { title: "" } },
			{ status: "ready", attrs: { tone: "info", count: 0, title: "" } },
		]);
	});

	it("ADM-CBL-10 맞춤 블록 속성을 고쳐 검증할 때 예약 속성과 미지원 · 추가 속성을 손실 없이 보존한다", () => {
		const before = { title: "옛 제목", mediaId: UUID, mediaIds: [UUID, OTHER], meta: { from: "import" } };
		const changed = changeAttrs(callout, before, { title: "새 제목" }, REASONS);
		// ADM-CBL-10.1
		expect([changed.errors, changed.attrs.title]).toEqual([null, "새 제목"]);
		// ADM-CBL-10.2
		expect(changed.attrs).toEqual({ ...before, title: "새 제목" });
	});
});

describe("맞춤 블록 속성의 여러 줄 칸", () => {
	it("자식이 없는 블록의 `source`만 여러 줄이고, 글이 하나뿐이어도 제목은 한 줄이다", () => {
		expect([math, badge].map((definition) => attrFields(definition)[0]?.multiline ?? false)).toEqual([true, false]);
	});
});

describe("맞춤 블록 변환", () => {
	it("종류가 객체의 기본 이름(`__proto__` 등)과 같은 블록도 최상위와 안쪽에서 원형 그대로 왕복한다", () => {
		const odd = (at: string) =>
			["__proto__", "constructor", "toString"].map(
				(type): Block => ({ id: `${at}-${type}`, type, attrs: { a: 1 }, content: [{ type: "text", text: "글" }] }),
			);
		const blocks: Block[] = [...odd("top"), { id: "call", type: "callout", children: odd("in") }];
		const { nodes, blocks: back } = roundTrip(blocks, siteBlocks);
		const raws = ["montiRawBlock", "montiRawBlock", "montiRawBlock"];
		expect(typesIn(nodes)).toEqual([...raws, "customBlocks_callout", ...raws]);
		expect(back).toEqual(blocks);
	});

	it("ADM-CBL-11 등록된 맞춤 블록이 전용 편집 노드로 docToTiptap과 tiptapToDoc을 손실 없이 왕복한다", () => {
		const blocks: Block[] = [
			{
				id: "call",
				type: "callout",
				attrs: { tone: "warning", title: "주의", mediaId: UUID, meta: { from: "import" } },
				children: [p("call-p")],
			},
			{ id: "col", type: "collapsible", attrs: { defaultOpen: false }, children: [p("col-p")] },
			{
				id: "tabs",
				type: "tabs",
				children: [{ id: "tab", type: "tab", attrs: { label: "npm" }, children: [p("tab-p")] }],
			},
			{ id: "tabs-0", type: "tabs", children: [] },
			{
				id: "files",
				type: "codeExplorer",
				attrs: { open: "a.ts" },
				children: [
					{ id: "code", type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "let a;" }] },
				],
			},
			{ id: "ban", type: "banner", attrs: { badge: "새 소식" }, content: [{ type: "text", text: "알림" }] },
			{ id: "eq", type: "math", attrs: { source: "a^2\n+b^2" } },
		];
		const { nodes, blocks: back } = roundTrip(blocks, siteBlocks);
		// ADM-CBL-11.1
		expect(typesIn(nodes).filter((type) => type === "montiRawBlock")).toEqual([]);
		// ADM-CBL-11.1
		expect(nodes[3]?.content).toBeUndefined();
		// ADM-CBL-11.2
		expect(back).toEqual(blocks);
	});

	it("ADM-CBL-12 내장 블록 충돌 · 중복 정의 · 프로토타입 키 · 빈 자식 제한 · 허용되지 않은 자식 · 32단계 초과 중첩을 걸러 원형을 보존한다", () => {
		const named = (type: string, children?: readonly string[]): BlockDefinition => ({
			type,
			holds: "blocks",
			children,
		});
		const definitions = [
			...["paragraph", "image", "__proto__", "constructor", "toString", "", "빈 칸"].map((type) => named(type)),
			named("noChild", []),
			named("lostChild", ["unknownChild"]),
			named("twice"),
			{ type: "twice", holds: "text" } satisfies BlockDefinition,
			...siteBlocks,
		];
		const registry = blockRegistry(definitions);
		// ADM-CBL-12.1
		expect([...registry.keys()]).toEqual(["twice", ...siteBlocks.map(({ type }) => type)]);
		// ADM-CBL-12.1
		expect(registry.get("twice")?.holds).toBe("text");

		const kept: Block[] = [
			{ id: "none", type: "noChild", children: [] },
			{ id: "lost", type: "lostChild", children: [{ id: "u", type: "unknownChild", attrs: { a: 1 } }] },
			{ id: "tabs", type: "tabs", children: [p("tabs-p")] },
		];
		const small = roundTrip(kept, definitions);
		const deep = roundTrip([nested(33)], definitions);
		// ADM-CBL-12.2
		expect(small.nodes.map((node) => node.type)).toEqual(kept.map(() => "montiRawBlock"));
		// ADM-CBL-12.2
		expect(typesIn(deep.nodes).filter((type) => type === "montiRawBlock")).toHaveLength(1);
		// ADM-CBL-12.2
		expect([small.blocks, deep.blocks]).toEqual([kept, [nested(33)]]);
	});
});

describe("맞춤 블록 붙여넣기", () => {
	it("ADM-CBL-13 붙여넣기 검증은 삽입 위치 깊이를 더한 32단계 초과와 속성 · 예약 미디어 위반을 거절한다", () => {
		const definitions = blockDefinitions(siteBlocks);
		const call = (attrs: Record<string, unknown>): Block => ({ id: "c", type: "callout", attrs, children: [p("c-p")] });
		const accepts = (block: Block) => isPastableBlock(block, { definitions, baseDepth: 15 });
		// ADM-CBL-13.1
		expect(
			[nested(20), call({ tone: "loud" }), call({ mediaId: "x" }), call({ mediaIds: [UUID, "x"] })].map(accepts),
		).toEqual([false, false, false, false]);
		// ADM-CBL-13.2
		expect(accepts(call({ tone: "info", mediaId: UUID, mediaIds: [UUID] }))).toBe(true);
	});

	it("편집기가 전용 노드로 다루지 않는 정의(`children: []`)도 속성을 검사하고, 정의가 없는 종류는 받는다", () => {
		const locked: BlockDefinition = {
			type: "locked",
			holds: "blocks",
			children: [],
			attrs: z.object({ level: z.number() }),
		};
		const definitions = blockDefinitions([callout, locked]);
		const accepts = (type: string, attrs: Block["attrs"]) => isPastableBlock({ id: "a", type, attrs }, { definitions });
		expect([
			accepts("locked", { level: "높음" }),
			accepts("locked", { level: 1 }),
			accepts("unknown", { level: "높음" }),
			accepts("unknown", { constructor: 1 }),
		]).toEqual([false, true, true, true]);
	});

	it("깊이는 삽입 위치와 합쳐 꼭 32단계까지 받는다", () => {
		const definitions = blockDefinitions([callout, tabs]);
		expect([17, 18].map((depth) => isPastableBlock(nested(depth), { definitions, baseDepth: 15 }))).toEqual([
			true,
			false,
		]);
	});
});
