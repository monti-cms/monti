import type { MarkDefinition } from "@monti-cms/core";
import { getSchema } from "@tiptap/react";
import { expect, it } from "vitest";
import { z } from "zod";
import { ko } from "../../../../shared/i18n/ko.ts";
import { NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "../../model/inline-adapter.ts";
import { markRegistry } from "../../model/mark-registry.ts";
import { changeAttrs, initialAttrs } from "../../model/zod-attrs.ts";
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
