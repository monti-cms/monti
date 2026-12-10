import type { Block, Doc } from "@monti-cms/core";
import { isRecord, MAX_DEPTH, uniqueId } from "./safe-url";
import type { TocItem, TocOptions } from "./types";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

interface HeadingIndex {
	items: TocItem[];
	idsByBlock: WeakMap<Block, string>;
	usedIds: Set<string>;
}

/** 제목 단계를 `1`~`6` 정수로 정규화한다. 범위 밖이거나 정수가 아니면 `2`다. */
export function normalizeLevel(value: unknown): HeadingLevel {
	if (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 6) {
		return value as HeadingLevel;
	}
	return 2;
}

/** 인라인 목록에서 `text`와 `hardBreak`만 이어 평문 문자열을 만든다. */
export function plainTextOf(content: unknown, breakText: string): string {
	if (!Array.isArray(content)) return "";
	let out = "";
	for (const node of content) {
		if (!isRecord(node)) continue;
		if (node.type === "text" && typeof node.text === "string") out += node.text;
		else if (node.type === "hardBreak") out += breakText;
	}
	return out;
}

/** 제목 텍스트를 유니코드 친화적인 앵커 슬러그로 바꾼다. 비면 `"section"`을 사용한다. */
function slugify(text: string): string {
	const slug = text
		.toLowerCase()
		.replace(/\s+/g, "-")
		.replace(/[^\p{L}\p{M}\p{N}_-]/gu, "")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
	return slug === "" ? "section" : slug;
}

function walkHeadings(blocks: readonly Block[], depth: number, prefix: string, index: HeadingIndex): void {
	if (depth > MAX_DEPTH) return;
	for (const block of blocks) {
		if (!isRecord(block)) continue;
		if (block.type === "heading") {
			const text = plainTextOf(block.content, " ").trim();
			const id = uniqueId(`${prefix}${slugify(text)}`, index.usedIds);
			index.idsByBlock.set(block, id);
			index.items.push({ id, level: normalizeLevel(block.attrs?.level), text });
		}
		if (Array.isArray(block.children)) walkHeadings(block.children, depth + 1, prefix, index);
	}
}

/** 문서의 제목 목록과 블록별 결정적 ID 맵, 사용된 ID 집합을 함께 계산한다. */
export function collectHeadings(blocks: readonly Block[], idPrefix: string): HeadingIndex {
	const index: HeadingIndex = { items: [], idsByBlock: new WeakMap(), usedIds: new Set() };
	walkHeadings(blocks, 1, idPrefix, index);
	return index;
}

/** 문서의 모든 제목 블록에서 읽기 순서대로 목차 항목을 추출한다. */
export function tocOf(doc: Doc, options?: TocOptions): TocItem[] {
	return collectHeadings(doc.blocks, options?.idPrefix ?? "").items;
}
