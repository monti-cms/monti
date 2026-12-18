import type { Block } from "../../../data/types.ts";
import type { TiptapNode } from "./tiptap-json.ts";

/** `Block.id`를 갖는 TipTap 노드 종류. */
export const BLOCK_ID_TYPES: ReadonlySet<string> = new Set([
	"paragraph",
	"heading",
	"bulletList",
	"orderedList",
	"listItem",
	"taskList",
	"taskItem",
	"blockquote",
	"codeBlock",
	"horizontalRule",
	"image",
	"file",
	"table",
	"footnote",
	"montiRawBlock",
]);

/** 변환 한 번 동안 블록 id를 겹치지 않게 나눠 주는 창구. */
export interface BlockIds {
	/** 기존 id는 유지하고, 비었거나 중복된 블록에만 새 id를 준다. */
	take: (preferred: unknown) => string;
}

/** 원형 보존 블록 트리 안의 id도 예약 집합에 모은다. */
export function collectRawIds(block: Block, reserved: Set<string>): void {
	if (typeof block.id === "string" && block.id !== "") reserved.add(block.id);
	for (const child of block.children ?? []) collectRawIds(child, reserved);
}

/** 기존 트리 전체에서 이미 쓰이고 있는 블록 id를 먼저 예약한다(새 블록이 기존 id를 뺏지 못하게). */
function collectReservedIds(nodes: readonly TiptapNode[] | undefined, reserved: Set<string>): void {
	for (const node of nodes ?? []) {
		const id = node.attrs?.blockId;
		if (typeof id === "string" && id !== "") reserved.add(id);
		if (node.type === "montiRawBlock" && node.attrs?.raw && typeof node.attrs.raw === "object") {
			collectRawIds(node.attrs.raw as Block, reserved);
		}
		collectReservedIds(node.content, reserved);
	}
}

/** `nodes`에 이미 있는 id를 예약한 창구를 만든다. */
export function createBlockIds(nodes: readonly TiptapNode[] | undefined): BlockIds {
	const reserved = new Set<string>();
	const emitted = new Set<string>();
	collectReservedIds(nodes, reserved);
	return {
		take(preferred) {
			if (typeof preferred === "string" && preferred !== "" && !emitted.has(preferred)) {
				emitted.add(preferred);
				return preferred;
			}
			let index = emitted.size + 1;
			while (reserved.has(`b-${index}`) || emitted.has(`b-${index}`)) index += 1;
			const id = `b-${index}`;
			emitted.add(id);
			return id;
		},
	};
}

function renewed(block: Block, fresh: () => string): Block {
	return block.children
		? { ...block, children: block.children.map((child) => ({ ...renewed(child, fresh), id: fresh() })) }
		: block;
}

/** 원형 보존 블록 안쪽 자식 블록의 id를 모두 새로 받는다. 바깥 id는 노드의 `blockId`가 맡고, 글 안의 각주 참조 id는 건드리지 않는다. */
export const renewChildIds = (block: Block, fresh: () => string): Block => renewed(structuredClone(block), fresh);
