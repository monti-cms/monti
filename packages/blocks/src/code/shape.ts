import { z } from "zod";
import type { Inline } from "./types";
import { CODE_TEXT_EFFECTS, EFFECT_NAME } from "./values";

export const LineEffectShape = z.object({
	name: z.string().regex(EFFECT_NAME),
	start: z.int().min(0),
	end: z.int(),
	attrs: z.strictObject({ open: z.literal(true).optional(), id: z.string().optional() }).optional(),
});

export const CodeRuleShape = z.object({
	scope: z.enum(["document", "line"]),
	line: z.int().min(0).optional(),
	name: z.enum(CODE_TEXT_EFFECTS),
	pattern: z.string(),
	flags: z.string(),
	attrs: z.strictObject({ open: z.literal(true).optional(), text: z.string().optional() }).optional(),
});

/** 저장하는 코드 블록 `attrs`의 스키마. 꺼 둔 줄 번호는 적지 않는다. */
export const CodeBlockAttrsShape = z.object({
	language: z.string().optional(),
	title: z.string().optional(),
	lineNumbers: z.literal(true).optional(),
	meta: z.string().optional(),
	lines: z.array(LineEffectShape).optional(),
	rules: z.array(CodeRuleShape).optional(),
});
export type CodeBlockAttrs = z.infer<typeof CodeBlockAttrsShape>;

function inlineText(part: Inline): string {
	if (part.type === "text") return part.text;
	return part.type === "hardBreak" ? "\n" : "";
}

/** 코드 블록의 글을 이은 코드. */
export const codeOf = (content: readonly Inline[] = []): string => content.map(inlineText).join("");

/** 줄마다 첫 글자의 자리. */
export function lineStarts(code: string): number[] {
	const starts = [0];
	for (let at = code.indexOf("\n"); at !== -1; at = code.indexOf("\n", at + 1)) starts.push(at + 1);
	return starts;
}

/** Shiki의 글꼴 표시를 옮긴 스타일. */
export function fontStyleCss(fontStyle: number | undefined = 0): { fontStyle?: "italic"; fontWeight?: 700 } {
	return {
		...(fontStyle & 1 ? { fontStyle: "italic" as const } : {}),
		...(fontStyle & 2 ? { fontWeight: 700 as const } : {}),
	};
}

/** 물려받은 속성은 빼고 읽는 값. */
export const ownValue = (record: object | undefined, key: string): unknown =>
	record && Object.hasOwn(record, key) ? Reflect.get(record, key) : undefined;
