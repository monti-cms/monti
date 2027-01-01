import type { Block, Doc } from "@monti-cms/core";
import type { InboxLink } from "../../types.ts";
import { isSafeExternalUrl } from "./capture.ts";
import { hasLinkTo } from "./link.ts";

// 조각을 편집기 본문에 넣을 블록 배열이나 클립보드 복사 문자열로 바꾸는 순수 계산.

export interface InsertableItem {
	title: string | null;
	link: InboxLink | null;
	body?: Doc | null;
}

function collectIds(blocks: readonly Block[], map: Map<string, string>): void {
	for (const block of blocks) {
		map.set(block.id, crypto.randomUUID());
		if (block.children) collectIds(block.children, map);
	}
}

/** 인라인 목록(`content`)과 표 셀 배열(`attrs.rows`) 안의 모든 `footnoteRef.id`를 새 ID로 바꾼다. */
function remapFootnotes(value: unknown, map: ReadonlyMap<string, string>): unknown {
	if (Array.isArray(value)) return value.map((inner) => remapFootnotes(inner, map));
	const { type, id } = Object(value);
	return type === "footnoteRef" ? { ...Object(value), id: map.get(id) ?? id } : value;
}

function applyIds(blocks: readonly Block[], map: ReadonlyMap<string, string>): Block[] {
	return blocks.map((block) => {
		const attrs =
			block.attrs && "rows" in block.attrs
				? { ...block.attrs, rows: remapFootnotes(block.attrs.rows, map) }
				: block.attrs;
		const content = block.content ? (remapFootnotes(block.content, map) as Block["content"]) : undefined;
		return {
			...block,
			id: map.get(block.id) ?? block.id,
			...(attrs ? { attrs } : undefined),
			...(content ? { content } : undefined),
			...(block.children ? { children: applyIds(block.children, map) } : undefined),
		};
	});
}

function linkParagraph(link: InboxLink): Block {
	return {
		id: crypto.randomUUID(),
		type: "paragraph",
		content: [{ type: "text", text: link.title || link.url, marks: [{ type: "link", href: link.url }] }],
	};
}

/** 조각의 안전한 링크와 본문을 편집기 삽입용 블록 배열(새 고유 ID · 표 셀 포함 각주 참조 치환)로 만든다. 본문에 이미 있는 링크는 더하지 않는다. */
export function blocksForInsert({ title, link, body }: InsertableItem): Block[] {
	const out: Block[] = [];
	if (link && isSafeExternalUrl(link.url) && !hasLinkTo(body?.blocks ?? [], link.url)) out.push(linkParagraph(link));
	if (body && body.blocks.length > 0) {
		const map = new Map<string, string>();
		collectIds(body.blocks, map);
		out.push(...applyIds(body.blocks, map));
	}
	if (out.length === 0 && title) {
		out.push({ id: crypto.randomUUID(), type: "paragraph", content: [{ type: "text", text: title }] });
	}
	return out;
}

function inlineText(value: unknown): string {
	if (!Array.isArray(value)) return "";
	return value
		.map((span) => {
			if (!span || typeof span !== "object") return "";
			if ("type" in span && span.type === "text" && "text" in span) return String(span.text);
			if ("type" in span && span.type === "hardBreak") return "\n";
			return "";
		})
		.join("");
}

function tableLines(rows: unknown): string[] {
	if (!Array.isArray(rows)) return [];
	return rows.flatMap((row) => {
		if (!Array.isArray(row)) return [];
		const line = row.map(inlineText).join("\t");
		return line.trim() !== "" ? [line] : [];
	});
}

function blockText(blocks: readonly Block[]): string[] {
	return blocks.flatMap((block) => {
		const inline = inlineText(block.content);
		const table = block.type === "table" ? tableLines(block.attrs?.rows) : [];
		return [...(inline ? [inline] : []), ...table, ...(block.children ? blockText(block.children) : [])];
	});
}

/** 조각에서 클립보드에 복사할 읽기용 텍스트(표 셀 포함)를 뽑는다. 본문 글에 이미 적힌 주소는 더하지 않는다. */
export function copyTextOf(item: {
	title: string | null;
	link: InboxLink | null;
	excerpt?: string | null;
	body?: Doc | null;
}): string {
	const bodyLines = item.body ? blockText(item.body.blocks) : item.excerpt ? [item.excerpt] : [];
	const url = item.link && isSafeExternalUrl(item.link.url) ? item.link.url : undefined;
	const written = bodyLines.some((line) => line.split(/\s+/).some((word) => word === url));
	const parts = [...(item.title ? [item.title] : []), ...(url && !written ? [url] : []), ...bodyLines];
	return parts.join("\n");
}
