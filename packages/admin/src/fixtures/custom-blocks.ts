import type { BlockDefinition } from "@monti-cms/core";
import { z } from "zod";

// 테스트와 스토리가 함께 쓰는 사이트의 맞춤 블록 정의. 화면 코드는 이 파일을 가져오지 않는다.

export const callout: BlockDefinition = {
	type: "callout",
	holds: "blocks",
	attrs: z.object({ tone: z.enum(["info", "warning"]).optional(), title: z.string().optional() }),
};
const collapsible: BlockDefinition = {
	type: "collapsible",
	holds: "blocks",
	attrs: z.object({ title: z.string().optional(), defaultOpen: z.boolean().optional() }),
};
const banner: BlockDefinition = {
	type: "banner",
	holds: "text",
	attrs: z.object({ badge: z.string().optional() }),
};
export const math: BlockDefinition = { type: "math", holds: "nothing", attrs: z.object({ source: z.string() }) };
const metric: BlockDefinition = {
	type: "metric",
	holds: "nothing",
	attrs: z.object({ value: z.number(), label: z.string() }),
};
export const badge: BlockDefinition = {
	type: "badge",
	holds: "nothing",
	attrs: z.object({ title: z.string().min(1) }),
};
export const tabs: BlockDefinition = {
	type: "tabs",
	holds: "blocks",
	children: ["tab"],
	attrs: z.object({ defaultValue: z.string().optional() }),
};
const tab: BlockDefinition = { type: "tab", holds: "blocks", attrs: z.object({ label: z.string() }) };
const codeExplorer: BlockDefinition = {
	type: "codeExplorer",
	holds: "blocks",
	children: ["codeBlock"],
	attrs: z.object({ open: z.string().optional() }),
};
const strictGroup: BlockDefinition = { type: "strictGroup", holds: "blocks", children: ["strictItem"] };
const strictItem: BlockDefinition = {
	type: "strictItem",
	holds: "blocks",
	attrs: z.object({ label: z.string().min(1) }),
};

export const siteBlocks: readonly BlockDefinition[] = [
	callout,
	collapsible,
	banner,
	math,
	metric,
	badge,
	tabs,
	tab,
	codeExplorer,
	strictGroup,
	strictItem,
];
