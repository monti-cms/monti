import type { BlockDefinition } from "@monti-cms/core";
import { z } from "zod";
import { CALLOUT_TONES } from "./values";

/** 노트, 팁, 정보, 경고, 위험을 담는 상자. */
export const callout = Object.freeze({
	type: "callout",
	holds: "blocks",
	attrs: z.object({ tone: z.enum(CALLOUT_TONES).optional(), title: z.string().optional() }),
}) satisfies BlockDefinition;

/** 한 번에 하나씩 보이는 `tab`들. `defaultValue`는 처음 보일 탭이다. */
export const tabs = Object.freeze({
	type: "tabs",
	holds: "blocks",
	children: Object.freeze(["tab"]),
	attrs: z.object({ defaultValue: z.string().optional() }),
}) satisfies BlockDefinition;

/** `tabs` 안의 탭 하나. */
export const tab = Object.freeze({
	type: "tab",
	holds: "blocks",
	attrs: z.object({ label: z.string() }),
}) satisfies BlockDefinition;

/** 나란히 놓이는 `column`들. */
export const columns = Object.freeze({
	type: "columns",
	holds: "blocks",
	children: Object.freeze(["column"]),
	attrs: z.object({ widths: z.string().optional() }),
}) satisfies BlockDefinition;

/** `columns` 안의 단 하나. */
export const column = Object.freeze({ type: "column", holds: "blocks" }) satisfies BlockDefinition;

/** 제목을 눌러 여닫는 부분. */
export const collapsible = Object.freeze({
	type: "collapsible",
	holds: "blocks",
	attrs: z.object({ title: z.string().optional(), defaultOpen: z.boolean().optional() }),
}) satisfies BlockDefinition;

/** 여러 파일의 코드를 담는 탐색기. `open`은 처음 열 파일이다. */
export const codeExplorer = Object.freeze({
	type: "codeExplorer",
	holds: "blocks",
	children: Object.freeze(["codeBlock"]),
	attrs: z.object({ open: z.string().optional() }),
}) satisfies BlockDefinition;

/** LaTeX 수식. */
export const math = Object.freeze({
	type: "math",
	holds: "nothing",
	attrs: z.object({ source: z.string() }),
}) satisfies BlockDefinition;

/** Mermaid 다이어그램. */
export const mermaid = Object.freeze({
	type: "mermaid",
	holds: "nothing",
	attrs: z.object({ source: z.string() }),
}) satisfies BlockDefinition;

/** 차트. */
export const chart = Object.freeze({
	type: "chart",
	holds: "nothing",
	attrs: z.object({ source: z.string() }),
}) satisfies BlockDefinition;

/** 블록 정의 전체. 읽기 전용이라 `monti.config.ts`에는 `[...blocks]`로 펼쳐 넘긴다. */
export const blocks = Object.freeze([
	callout,
	tabs,
	tab,
	columns,
	column,
	collapsible,
	codeExplorer,
	math,
	mermaid,
	chart,
] as const) satisfies readonly BlockDefinition[];
