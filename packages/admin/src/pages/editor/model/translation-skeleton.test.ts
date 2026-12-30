import { expect, it } from "vitest";
import type { Block } from "../../../data/types.ts";
import { siteBlocks } from "../../../fixtures/custom-blocks.ts";
import { buildTranslationSkeleton, linkableUnitIds } from "./translation-skeleton.ts";

const text = (value: string) => ({ type: "text" as const, text: value });

const SOURCE: Block[] = [
	{ id: "h", type: "heading", attrs: { level: 2 }, content: [text("제목")] },
	{ id: "p", type: "paragraph", attrs: { align: "center" }, content: [text("문단"), { type: "hardBreak" }] },
	{
		id: "ul",
		type: "bulletList",
		children: [{ id: "li", type: "listItem", children: [{ id: "li-p", type: "paragraph", content: [text("항목")] }] }],
	},
	{ id: "q", type: "quote", children: [{ id: "q-p", type: "paragraph", content: [text("인용")] }] },
	{
		id: "t",
		type: "table",
		attrs: {
			header: true,
			rows: [
				[[text("가")], [text("나")]],
				[[], [text("다")]],
			],
		},
	},
	{ id: "fn", type: "footnote", content: [text("각주")] },
	{ id: "hr", type: "divider" },
	{ id: "code", type: "codeBlock", attrs: { language: "ts" }, content: [text("const x = 1;")] },
	{ id: "img", type: "image", attrs: { media_id: "m-1", alt: "" } },
	{ id: "file", type: "file", attrs: { media_id: "m-2" } },
];

const ids = (blocks: readonly Block[]): string[] => blocks.flatMap((block) => [block.id, ...ids(block.children ?? [])]);

it("ADM-TRN-32 원문 본문에서 번역 시작용 골격 문서와 즉시 연결·대기 연결 쌍을 만든다", () => {
	let n = 0;
	// 원문 `id`("h")와 겹치는 값도 내어, 겹치면 다시 받는지 본다.
	const makeId = () => (n++ === 0 ? "h" : `n${n}`);
	const { doc, immediateLinks, pendingLinks } = buildTranslationSkeleton({ blocks: SOURCE }, { makeId });
	const [h, p, ul, q, t, fn, hr, code, img, file] = doc.blocks as Block[];
	const fresh = ids(doc.blocks);
	const pendingBySource = Object.fromEntries(
		Object.entries(pendingLinks).map(([target, { sourceId, ...hint }]) => [sourceId, { target, ...hint }]),
	);
	// ADM-TRN-32.1
	expect({
		unique: new Set(fresh).size === fresh.length && fresh.every((id) => !ids(SOURCE).includes(id)),
		shapes: [h, p, ul, q, t, fn].map((block) => ({ ...block, id: undefined, children: undefined })),
		nested: [ul?.children?.[0]?.children?.[0]?.content, q?.children?.[0]?.content],
		pending: pendingBySource,
	}).toEqual({
		unique: true,
		shapes: [
			{ type: "heading", attrs: { level: 2 }, content: [] },
			{ type: "paragraph", attrs: { align: "center" }, content: [] },
			{ type: "bulletList" },
			{ type: "quote" },
			{
				type: "table",
				attrs: {
					header: true,
					rows: [
						[[], []],
						[[], []],
					],
				},
			},
			{ type: "footnote", content: [] },
		],
		nested: [[], []],
		pending: {
			h: { target: h?.id, text: "제목" },
			p: { target: p?.id, text: "문단\n" },
			"li-p": { target: ul?.children?.[0]?.children?.[0]?.id, text: "항목" },
			"q-p": { target: q?.children?.[0]?.id, text: "인용" },
			t: {
				target: t?.id,
				cells: [
					["가", "나"],
					["", "다"],
				],
			},
			fn: { target: fn?.id, text: "각주" },
		},
	});
	// ADM-TRN-32.2
	expect({
		copies: [code, img, file].map((block) => ({ ...block, id: undefined })),
		immediateLinks,
		divider: [
			hr?.type,
			immediateLinks.some(([, target]) => target === hr?.id),
			Object.hasOwn(pendingLinks, hr?.id ?? ""),
		],
	}).toEqual({
		copies: [
			{ type: "codeBlock", attrs: { language: "ts" }, content: [text("const x = 1;")] },
			{ type: "image", attrs: { media_id: "m-1", alt: "" } },
			{ type: "file", attrs: { media_id: "m-2" } },
		],
		immediateLinks: [
			["code", code?.id],
			["img", img?.id],
			["file", file?.id],
		],
		divider: ["divider", false, false],
	});
});

it("ADM-CBL-22 번역 골격 생성과 연결 가능 블록 계산이 등록된 커스텀 블록의 holds 규칙과 빈 컨테이너 보존을 코어와 동일하게 따른다", () => {
	const inner = (id: string): Block => ({ id, type: "paragraph", content: [text(id)] });
	const source: Block[] = [
		{ id: "callout", type: "callout", attrs: { tone: "info" }, children: [inner("callout-p")] },
		{
			id: "tabs",
			type: "tabs",
			children: [{ id: "tab", type: "tab", attrs: { label: "첫째" }, children: [inner("tab-p")] }],
		},
		{ id: "empty", type: "tabs", attrs: { defaultValue: "a" }, children: [] },
		{ id: "banner", type: "banner", attrs: { badge: "새" }, content: [text("알림")] },
		{ id: "math", type: "math", attrs: { source: "a+b" } },
	];
	let n = 0;
	const skeleton = buildTranslationSkeleton({ blocks: source }, { blocks: siteBlocks, makeId: () => `n${n++}` });
	const [callout, tabs, empty, banner, math] = skeleton.doc.blocks;
	const linkable = [...linkableUnitIds({ blocks: source }, siteBlocks)];
	const pending = Object.entries(skeleton.pendingLinks).map(([target, { sourceId }]) => [sourceId, target]);

	const tab = tabs?.children?.[0];
	// ADM-CBL-22.1
	expect({
		shapes: [callout, tabs, tab, empty].map((block) => [block?.type, block?.attrs, block?.children?.length]),
		pending: pending.filter(([sourceId]) => sourceId !== "banner"),
		containers: [...linkable, ...skeleton.immediateLinks.flat(), ...pending.flat()].filter((id) =>
			["callout", "tabs", "tab", "empty", ...[callout, tabs, tab, empty].map((block) => block?.id)].includes(id),
		),
		inner: linkable.filter((id) => id?.endsWith("-p")),
	}).toEqual({
		shapes: [
			["callout", { tone: "info" }, 1],
			["tabs", undefined, 1],
			["tab", { label: "첫째" }, 1],
			["tabs", { defaultValue: "a" }, 0],
		],
		pending: [
			["callout-p", callout?.children?.[0]?.id],
			["tab-p", tab?.children?.[0]?.id],
		],
		containers: [],
		inner: ["callout-p", "tab-p"],
	});
	// ADM-CBL-22.2
	expect({
		block: { ...banner, id: undefined },
		placeholder: skeleton.pendingLinks[banner?.id ?? ""],
		linkable: linkable.includes("banner"),
	}).toEqual({
		block: { type: "banner", attrs: { badge: "새" }, content: [] },
		placeholder: { sourceId: "banner", text: "알림" },
		linkable: true,
	});
	// ADM-CBL-22.3
	expect({
		block: { ...math, id: undefined },
		links: skeleton.immediateLinks,
		linkable: linkable.includes("math"),
	}).toEqual({
		block: { type: "math", attrs: { source: "a+b" } },
		links: [["math", math?.id]],
		linkable: true,
	});
});
