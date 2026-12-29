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

/** 마크 정의 전체. `monti.config.ts`의 `marks`에 그대로 넘길 수 있다. */
export const marks = Object.freeze([tooltip, color] as const) satisfies readonly MarkDefinition[];
