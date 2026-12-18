import type { Block } from "../../../data/types.ts";
import { extraAttrsOf, mergeExtraAttrs, type TiptapNode } from "./tiptap-json.ts";

/** 이미지 · 파일 블록에서 편집기가 직접 다루는 속성. 나머지 속성은 `extraAttrs`에 그대로 둔다. */
export const MEDIA_ATTRS = {
	image: ["mediaId", "src", "alt", "decorative", "caption", "align", "width", "widthPercent"],
	file: ["mediaId", "url", "label"],
} as const;

export type MediaBlockType = keyof typeof MEDIA_ATTRS;

/** Monti 이미지 · 파일 블록을 같은 이름의 TipTap 노드로 바꾼다. */
export function mediaBlockToTiptap(type: MediaBlockType, block: Block): TiptapNode {
	const attrs: Record<string, unknown> = { blockId: block.id };
	for (const key of MEDIA_ATTRS[type]) {
		if (block.attrs?.[key] !== undefined) attrs[key] = block.attrs[key];
	}
	const extraAttrs = extraAttrsOf(block.attrs, MEDIA_ATTRS[type]);
	return { type, attrs: extraAttrs ? { ...attrs, extraAttrs } : attrs };
}

/** TipTap 이미지 · 파일 노드를 Monti 블록으로 바꾼다. 비어 있는 속성은 남기지 않는다. */
export function mediaNodeToBlock(type: MediaBlockType, node: TiptapNode, id: string): Block {
	const known: Record<string, unknown> = {};
	for (const key of MEDIA_ATTRS[type]) {
		const value = node.attrs?.[key];
		if (value !== undefined && value !== null) known[key] = value;
	}
	const attrs = mergeExtraAttrs(known, node.attrs?.extraAttrs);
	return attrs ? { id, type, attrs } : { id, type };
}
