import type { Block } from "@monti-cms/core";
import { componentOf, isRecord, MAX_DEPTH, uniqueId } from "./safe-url";
import type { RenderComponents } from "./types";

/** `core`가 내장하는 본문 흐름 블록 이름 집합(`footnote`는 하단 섹션에서 별도 렌더링). */
export const BUILT_IN_BLOCK_TYPES: ReadonlySet<string> = new Set([
	"paragraph",
	"heading",
	"codeBlock",
	"bulletList",
	"orderedList",
	"checklist",
	"listItem",
	"quote",
	"divider",
	"image",
	"file",
	"table",
]);

export interface FootnoteEntry {
	block: Block;
	number: number;
	fnId: string;
	firstRefId: string;
}

interface FootnoteRefBinding {
	number: number;
	fnId: string;
	refId: string;
}

export interface FootnoteIndex {
	entries: FootnoteEntry[];
	nextRef(footnoteId: string): FootnoteRefBinding | undefined;
}

interface Collector {
	definitions: Map<string, Block>;
	entries: FootnoteEntry[];
	byId: Map<string, { entry: FootnoteEntry; refs: string[] }>;
	usedIds: Set<string>;
	components?: RenderComponents;
	prefix: string;
}

function collectDefinitions(blocks: readonly Block[], depth: number, definitions: Map<string, Block>): void {
	if (depth > MAX_DEPTH) return;
	for (const block of blocks) {
		if (!isRecord(block)) continue;
		if (block.type === "footnote" && typeof block.id === "string" && !definitions.has(block.id)) {
			definitions.set(block.id, block);
		}
		if (Array.isArray(block.children)) collectDefinitions(block.children, depth + 1, definitions);
	}
}

function registerRef(collector: Collector, id: string): void {
	const definition = collector.definitions.get(id);
	if (!definition) return;
	const existing = collector.byId.get(id);
	if (existing) {
		const refId = uniqueId(
			`${collector.prefix}fnref-${existing.entry.number}-${existing.refs.length + 1}`,
			collector.usedIds,
		);
		existing.refs.push(refId);
		return;
	}
	const number = collector.entries.length + 1;
	const fnId = uniqueId(`${collector.prefix}fn-${number}`, collector.usedIds);
	const firstRefId = uniqueId(`${collector.prefix}fnref-${number}`, collector.usedIds);
	const entry: FootnoteEntry = { block: definition, number, fnId, firstRefId };
	collector.entries.push(entry);
	collector.byId.set(id, { entry, refs: [firstRefId] });
}

function scanInlines(content: unknown, collector: Collector): void {
	if (!Array.isArray(content)) return;
	for (const node of content) {
		if (isRecord(node) && node.type === "footnoteRef" && typeof node.id === "string") {
			registerRef(collector, node.id);
		}
	}
}

function scanTableRows(rows: unknown, collector: Collector): void {
	if (!Array.isArray(rows)) return;
	for (const row of rows) {
		if (!Array.isArray(row)) continue;
		for (const cell of row) scanInlines(cell, collector);
	}
}

/** `core`가 내장하는 8종 마크 이름 집합(블록 컴포넌트와 이름 충돌 방지). */
export const BUILT_IN_MARK_TYPES: ReadonlySet<string> = new Set([
	"bold",
	"italic",
	"underline",
	"strike",
	"code",
	"sup",
	"sub",
	"link",
]);

/** 내장 기본 렌더러가 `content`·`children`을 그리지 않는 블록(`components`로 덮어쓰지 않은 경우). */
export const BUILT_IN_VOID_BLOCKS: ReadonlySet<string> = new Set(["divider", "image", "file"]);

function walkRefs(blocks: readonly Block[], depth: number, collector: Collector): void {
	if (depth > MAX_DEPTH) return;
	for (const block of blocks) {
		if (!isRecord(block) || block.type === "codeBlock" || block.type === "footnote") continue;
		if (BUILT_IN_MARK_TYPES.has(block.type)) continue;
		const hasCustom = componentOf(collector.components, block.type) !== undefined;
		if (!hasCustom && !BUILT_IN_BLOCK_TYPES.has(block.type)) continue;
		if (!hasCustom && BUILT_IN_VOID_BLOCKS.has(block.type)) continue;
		if (block.type === "table") scanTableRows(block.attrs?.rows, collector);
		else if (Array.isArray(block.content)) scanInlines(block.content, collector);
		else if (Array.isArray(block.children)) walkRefs(block.children, depth + 1, collector);
	}
}

/** 문서에서 실제 렌더링되는 각주 참조를 수집해 번호와 고유 앵커 ID를 배정한다. */
export function collectFootnotes(
	blocks: readonly Block[],
	usedIds: Set<string>,
	components: RenderComponents | undefined,
	idPrefix: string,
): FootnoteIndex {
	const definitions = new Map<string, Block>();
	collectDefinitions(blocks, 1, definitions);
	const collector: Collector = { definitions, entries: [], byId: new Map(), usedIds, components, prefix: idPrefix };
	walkRefs(blocks, 1, collector);
	const cursors = new Map<string, number>();

	function nextRef(footnoteId: string): FootnoteRefBinding | undefined {
		const record = collector.byId.get(footnoteId);
		if (!record) return undefined;
		const index = cursors.get(footnoteId) ?? 0;
		const refId = record.refs[index];
		if (refId === undefined) return undefined;
		cursors.set(footnoteId, index + 1);
		return { number: record.entry.number, fnId: record.entry.fnId, refId };
	}

	return { entries: collector.entries, nextRef };
}
