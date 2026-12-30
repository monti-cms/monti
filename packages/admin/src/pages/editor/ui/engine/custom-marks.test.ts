import type { MarkDefinition } from "@monti-cms/core";
import { getSchema } from "@tiptap/react";
import { expect, it } from "vitest";
import { z } from "zod";
import { ko } from "../../../../shared/i18n/ko.ts";
import { NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "../../model/inline-adapter.ts";
import { markRegistry } from "../../model/mark-registry.ts";
import { isPastableBlock } from "../../model/pasted-block.ts";
import { attrFields, changeAttrs, initialAttrs } from "../../model/zod-attrs.ts";
import { createEditorExtensions } from "./extensions.ts";

const COLORS = z.enum(["red", "yellow"]).optional();
const color: MarkDefinition = {
	type: "color",
	attrs: z
		.object({ color: COLORS, background: COLORS })
		.refine((attrs) => Boolean(attrs.color || attrs.background), "글자색이나 배경색을 골라 주세요"),
};
const tooltip: MarkDefinition = { type: "tooltip", attrs: z.object({ text: z.string().min(1) }) };
const complexMark: MarkDefinition = {
	type: "complexMark",
	attrs: z.object({ target: z.object({ id: z.string() }) }),
};
const definitions: MarkDefinition[] = [
	...["bold", "link", "__proto__", "constructor", "toString", "", " ", "두 낱말"].map((type) => ({ type })),
	{ type: "color" },
	{ type: "highlight" },
	color,
	tooltip,
	complexMark,
];
const reasons = { required: "값이 없다", invalid: "값이 틀렸다" };

type Marks = Extract<InlineNode, { type: "text" }>["marks"];
const marked = (text: string, ...marks: NonNullable<Marks>): InlineNode => ({ type: "text", text, marks });

it("ADM-CBL-21 커스텀 마크 정의를 정규화하고 속성 병합·인라인 JSON 및 HTML 복사·붙여넣기 왕복에서 등록 마크와 추가 속성을 손실 없이 보존한다", () => {
	const registry = markRegistry(definitions);
	const complex = registry.get("complexMark");
	// ADM-CBL-21.1
	expect([[...registry.keys()].sort(), registry.get("color"), complex && initialAttrs(complex).status]).toEqual([
		["color", "complexMark", "highlight", "tooltip"],
		color,
		"unsupported",
	]);

	const before = { color: "red", extra: "keep" };
	// ADM-CBL-21.2
	expect(changeAttrs(color, before, { background: "yellow" }, reasons)).toEqual({
		attrs: { color: "red", background: "yellow", extra: "keep" },
		errors: null,
	});
	// ADM-CBL-21.2
	expect(changeAttrs(color, before, { color: undefined, background: undefined }, reasons).errors).toEqual({
		"": "글자색이나 배경색을 골라 주세요",
	});

	const inlines: InlineNode[] = [
		marked("강조", { type: "highlight" }),
		marked("색", { type: "color", color: "red", extra: "keep" }, { type: "bold" }),
		marked("설명", { type: "tooltip", text: "도움말" }),
		marked("옛것", { type: "legacyMark", level: 3 }),
	];
	const nodes = inlinesToTiptap(inlines, registry);
	const schema = getSchema(createEditorExtensions(ko, NO_CUSTOM_BLOCKS, registry));
	const names = (nodes ?? []).map((node) => node.marks?.[0]?.type ?? "");
	// ADM-CBL-21.3
	expect([
		new Set(names).size,
		names.map((name) => name === "montiRawMark"),
		names.every((name) => schema.marks[name] !== undefined),
		tiptapToInlines(nodes),
	]).toEqual([4, [false, false, false, true], true, inlines]);

	/** 편집기의 마크를 HTML로 적은 뒤 다시 읽는다. `edit`은 그 사이에 HTML 속성의 값을 고친다. 거절되면 `false`다. */
	const throughHtml = (node: (typeof inlines)[number], edit = (value: string) => value) => {
		const [json] = inlinesToTiptap([node], registry)?.[0]?.marks ?? [];
		const mark = schema.markFromJSON(json);
		const [tag, attributes] = mark.type.spec.toDOM?.(mark, true) as unknown as [string, Record<string, string>];
		const element = { getAttribute: (name: string) => (attributes[name] ? edit(attributes[name]) : null) };
		const [rule] = mark.type.spec.parseDOM ?? [];
		if (rule?.tag?.split("[")[0] !== tag || !rule.getAttrs) throw new Error("적은 HTML을 읽는 규칙이 없다");
		const attrs = rule.getAttrs(element as unknown as HTMLElement & string);
		return attrs === false
			? false
			: tiptapToInlines([
					{ type: "text", text: "글", marks: [{ type: mark.type.name, attrs: attrs as Record<string, unknown> }] },
				]);
	};
	// ADM-CBL-21.3
	expect([
		throughHtml(marked("글", { type: "highlight" })),
		throughHtml(marked("글", { type: "color", color: "red", extra: "keep" })),
		throughHtml(marked("글", { type: "tooltip", text: "도움말" })),
		throughHtml(marked("글", { type: "tooltip", text: "도움말" }), (value) => value.replace("도움말", "")),
	]).toEqual([
		[marked("글", { type: "highlight" })],
		[marked("글", { type: "color", color: "red", extra: "keep" })],
		[marked("글", { type: "tooltip", text: "도움말" })],
		false,
	]);
});

it("회귀: 원형 보존 마크로 붙여넣어도 등록된 마크는 정의에 맞을 때만 받고, 등록되지 않은 마크는 그대로 받는다", () => {
	const registry = markRegistry(definitions);
	const schema = getSchema(createEditorExtensions(ko, NO_CUSTOM_BLOCKS, registry));
	const [rule] = schema.marks.montiRawMark?.spec.parseDOM ?? [];
	const accepts = (raw: object) => {
		const element = { getAttribute: () => JSON.stringify(raw) } as unknown as HTMLElement & string;
		return rule?.getAttrs?.(element) !== false;
	};
	const raws = [
		{ type: "tooltip", text: "도움말", extra: "keep" },
		{ type: "legacyMark", level: 3 },
		{ type: "tooltip", text: "" },
		{ type: "color", extra: "keep" },
	];
	expect(raws.map(accepts)).toEqual([true, true, false, false]);

	const holding = (mark: { type: string }) => ({ id: "a", type: "legacyBlock", content: [marked("글", mark)] });
	expect(raws.map((raw) => isPastableBlock(holding(raw), { marks: registry }))).toEqual([true, true, false, false]);
});

it("회귀: 마크의 `mediaId`는 보통 속성처럼 칸으로 고치고, 블록에서는 예약 속성이라 칸을 두지 않는다", () => {
	const attrs = z.object({ mediaId: z.string().min(1), mediaIds: z.string().optional(), label: z.string().optional() });
	const names = (definition: Parameters<typeof attrFields>[0]) => attrFields(definition).map(({ name }) => name);
	expect([
		names({ type: "clip", attrs }),
		initialAttrs({ type: "clip", attrs }).status,
		names({ type: "clip", holds: "text", attrs }),
		initialAttrs({ type: "clip", holds: "text", attrs }).status,
	]).toEqual([["mediaId", "mediaIds", "label"], "needs-input", ["label"], "unsupported"]);
});
