import type { MarkDefinition } from "@monti-cms/core";
import { z } from "zod";
import { COLOR_NAMES } from "./values";

/** 글자에 붙는 설명. */
export const tooltip = Object.freeze({
	type: "tooltip",
	attrs: z.object({ text: z.string().min(1) }),
}) satisfies MarkDefinition;

/** 글자 색과 배경 색. 둘 중 하나는 있어야 한다. */
export const color = Object.freeze({
	type: "color",
	attrs: z
		.object({ color: z.enum(COLOR_NAMES).optional(), background: z.enum(COLOR_NAMES).optional() })
		.refine(
			(value) => value.color !== undefined || value.background !== undefined,
			"글자 색(color)이나 배경 색(background) 중 하나 이상이 있어야 합니다.",
		),
}) satisfies MarkDefinition;

/** 글에서 코드 블록의 이름 붙인 줄을 가리키는 연결. */
export const codeRef = Object.freeze({
	type: "codeRef",
	attrs: z.object({ block: z.string().min(1), anchor: z.string().min(1) }),
}) satisfies MarkDefinition;

/** 코드 안의 글자에 붙는 설명. */
export const codeTip = Object.freeze({
	type: "codeTip",
	attrs: z.object({ text: z.string().min(1) }),
}) satisfies MarkDefinition;

/** 코드 안에서 접어 두는 글자. `open`이면 펼친 채로 시작한다. */
export const codeFold = Object.freeze({
	type: "codeFold",
	attrs: z.object({ open: z.literal(true).optional() }),
}) satisfies MarkDefinition;

/** 마크 정의 전체. `monti.config.ts`의 `marks`에 그대로 넘길 수 있다. */
export const marks = Object.freeze([
	tooltip,
	color,
	codeRef,
	codeTip,
	codeFold,
] as const) satisfies readonly MarkDefinition[];

/** `marks` 가운데 코드 블록과 함께 쓰는 마크만 모은 것. */
export const codeMarks = Object.freeze([codeRef, codeTip, codeFold] as const) satisfies readonly MarkDefinition[];
