import type { Block, Doc } from "@monti-cms/core";
import type { InboxLink } from "../../types.ts";
import { isSafeExternalUrl } from "./capture.ts";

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

function applyIds(blocks: readonly Block[], map: ReadonlyMap<string, string>): Block[] {
	return blocks.map((block) => {
		const content = block.content?.map((span) =>
			span.type === "footnoteRef" ? { ...span, id: map.get(span.id) ?? span.id } : span,
		);
		return {
			...block,
			id: map.get(block.id) ?? block.id,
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

/** 조각의 안전한 링크와 본문을 편집기 삽입용 블록 배열(새 고유 ID · 각주 참조 치환 포함)로 만든다. */
export function blocksForInsert({ title, link, body }: InsertableItem): Block[] {
	const out: Block[] = [];
	if (link && isSafeExternalUrl(link.url)) out.push(linkParagraph(link));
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

function blockText(blocks: readonly Block[]): string[] {
	return blocks.flatMap((block) => {
		const inline = (block.content ?? []).map((span) => (span.type === "text" ? span.text : "\n")).join("");
		return [...(inline ? [inline] : []), ...(block.children ? blockText(block.children) : [])];
	});
}

/** 조각에서 클립보드에 복사할 읽기용 텍스트를 뽑는다. */
export function copyTextOf(item: {
	title: string | null;
	link: InboxLink | null;
	excerpt?: string | null;
	body?: Doc | null;
}): string {
	const bodyLines = item.body ? blockText(item.body.blocks) : item.excerpt ? [item.excerpt] : [];
	const parts = [
		...(item.title ? [item.title] : []),
		...(item.link && isSafeExternalUrl(item.link.url) ? [item.link.url] : []),
		...bodyLines,
	];
	return parts.join("\n");
}
