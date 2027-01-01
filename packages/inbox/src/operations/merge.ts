import { randomUUID } from "node:crypto";
import { type Block, type Doc, type ValidateDocOptions, validateDoc } from "@monti-cms/core";
import type { PromoteWarning, StoredItem } from "../types";
import { flatten, hasLinkTo } from "./doc";

/** 블록이 `attrs.mediaId`·`attrs.mediaIds`로 참조하는 미디어 ID들. 저장할 때 코어가 UUID인지 검사했다. */
function blockMediaIds({ attrs = {} }: Block): string[] {
	return [attrs.mediaId ?? [], attrs.mediaIds ?? []].flat().map((id) => String(id).toLowerCase());
}

/** 조각 본문 전체가 참조하는 미디어 ID들. 소문자로, 한 번씩. */
export function mediaIdsOf(item: StoredItem): string[] {
	return [...new Set(flatten(item.body?.blocks ?? []).flatMap(blockMediaIds))];
}

/**
 * `value` 안의 모든 각주 참조를 새 블록 ID로 바꾼다. 인라인 목록(`content`)과, 셀마다 인라인 목록을 담은 표의 `attrs.rows`를
 * 같은 방법으로 읽는다. `newIds`에 없는 ID는 그대로 둔다.
 */
function remapFootnotes(value: unknown, newIds: Map<string, string>): unknown {
	if (Array.isArray(value)) return value.map((inner) => remapFootnotes(inner, newIds));
	const { type, id } = Object(value);
	return type === "footnoteRef" ? { ...Object(value), id: newIds.get(id) ?? id } : value;
}

/** 비활성 미디어를 빼고 표 안의 각주 참조를 바꾼 블록 속성. 나머지 속성은 그대로 둔다. */
function copyAttrs(block: Block, newIds: Map<string, string>, activeMedia: Set<string>): Record<string, unknown> {
	const { mediaId, mediaIds, rows, ...rest } = block.attrs ?? {};
	const isActive = (id: unknown) => activeMedia.has(String(id).toLowerCase());
	if (isActive(mediaId)) rest.mediaId = mediaId;
	if (Array.isArray(mediaIds)) rest.mediaIds = mediaIds.filter(isActive);
	if (rows !== undefined) rest.rows = remapFootnotes(rows, newIds);
	return rest;
}

/** 새 ID를 붙이고 각주 참조와 미디어를 정리한 블록 사본. 자식 블록도 함께 바꾼다. */
function copyBlock(block: Block, newIds: Map<string, string>, activeMedia: Set<string>): Block {
	const { attrs, content, children } = block;
	const copy: Block = { ...block, id: newIds.get(block.id) ?? block.id };
	if (attrs !== undefined) copy.attrs = copyAttrs(block, newIds, activeMedia);
	if (content !== undefined) copy.content = remapFootnotes(content, newIds) as Block["content"];
	if (children !== undefined) copy.children = children.map((child) => copyBlock(child, newIds, activeMedia));
	return copy;
}

/** 조각 하나를 글의 블록들로 옮긴다: 제목은 소제목, 링크는 링크를 건 문단, 그 뒤에 본문이다. 본문에 이미 있는 링크는 더하지 않는다. */
function blocksOf(item: StoredItem, activeMedia: Set<string>): Block[] {
	const { title, link_url: href, link_title, body } = item;
	const blocks = body?.blocks ?? [];
	const lead: Block[] = [];
	if (title !== null) {
		const content: Block["content"] = [{ type: "text", text: title }];
		lead.push({ id: randomUUID(), type: "heading", attrs: { level: 2 }, content });
	}
	if (href !== null && !hasLinkTo(blocks, href)) {
		const content: Block["content"] = [{ type: "text", text: link_title ?? href, marks: [{ type: "link", href }] }];
		lead.push({ id: randomUUID(), type: "paragraph", content });
	}
	// 각주 참조가 각주보다 앞에 있을 수 있어, 새 ID를 모두 정한 뒤에 옮긴다.
	const newIds = new Map(flatten(blocks).map((block) => [block.id, randomUUID()]));
	return [...lead, ...blocks.map((block) => copyBlock(block, newIds, activeMedia))];
}

/**
 * 조각들을 받은 순서대로 한 본문으로 합친다. 비활성 미디어 참조는 빼고 알린다. 현재 블록 규칙과 맞지 않는 조각은 그 조각만
 * 건너뛰고 알린다. 남은 블록이 없으면 `body`를 생략한다.
 */
export function mergeItems(
	items: StoredItem[],
	activeMedia: Set<string>,
	{ blocks: definitions, marks }: ValidateDocOptions,
): { body?: Doc; warnings: PromoteWarning[] } {
	const merged: Block[] = [];
	const warnings: PromoteWarning[] = [];
	for (const item of items) {
		const item_id = item.id;
		const dropped = mediaIdsOf(item).filter((refId) => !activeMedia.has(refId));
		for (const refId of dropped) warnings.push({ kind: "dropped_reference", item_id, path: "body", refId });
		const blocks = blocksOf(item, activeMedia);
		const issues = validateDoc({ blocks }, { blocks: definitions, marks });
		if (issues.length > 0) warnings.push({ kind: "incompatible_body", item_id, issues });
		else merged.push(...blocks);
	}
	return merged.length === 0 ? { warnings } : { body: { blocks: merged }, warnings };
}
