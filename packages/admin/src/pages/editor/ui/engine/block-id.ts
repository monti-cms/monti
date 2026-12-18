import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";
import { pastedBlockAttrs } from "../../model/pasted-block.ts";

/** `Block.id`를 갖는 노드. */
const ID_BLOCKS = new Set([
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

/** 복사한 HTML의 JSON 속성을 읽는다. 깨진 값은 없는 것으로 본다. */
export function parseJsonAttr(raw: string | null): unknown {
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

const idOf = (node: ProseMirrorNode): string | null =>
	typeof node.attrs.blockId === "string" && node.attrs.blockId !== "" ? node.attrs.blockId : null;

/** `taken`에 없는 새 블록 id. */
export function newBlockId(taken: ReadonlySet<string>): string {
	let id = crypto.randomUUID().slice(0, 8);
	while (taken.has(id)) id = crypto.randomUUID().slice(0, 8);
	return id;
}

/** 문서에 이미 있는 블록 id. */
export function blockIdsIn(doc: ProseMirrorNode): Set<string> {
	const ids = new Set<string>();
	doc.descendants((node) => {
		const id = idOf(node);
		if (id) ids.add(id);
	});
	return ids;
}

/** `pos`가 `transactions`를 지나 옮겨 간 자리. 그 사이에 지워졌으면 없다. */
function mapThrough(transactions: readonly Transaction[], pos: number): number | null {
	let at = pos;
	for (const tr of transactions) {
		const mapped = tr.mapping.mapResult(at);
		if (mapped.deleted) return null;
		at = mapped.pos;
	}
	return at;
}

/** 편집 전부터 있던 블록의 지금 자리와 id. 복제본이 생겨도 원래 블록이 id를 지킨다. */
function keptBlocks(transactions: readonly Transaction[], oldState: EditorState, newState: EditorState) {
	const ids = new Set<string>();
	const positions = new Set<number>();
	oldState.doc.descendants((node, pos) => {
		const id = idOf(node);
		if (!ID_BLOCKS.has(node.type.name) || id === null || ids.has(id)) return;
		const at = mapThrough(transactions, pos);
		const now = at === null ? null : newState.doc.nodeAt(at);
		if (at === null || now?.type.name !== node.type.name || now.attrs.blockId !== id) return;
		ids.add(id);
		positions.add(at);
	});
	return { ids, positions };
}

/** Monti `Block.id`와 추가 `attrs`를 보존하고, 새로 생기거나 붙여넣어 중복된 블록에 고유 id를 부여한다. */
export const BlockIdExtension = Extension.create({
	name: "montiBlockId",
	addGlobalAttributes() {
		return [
			{
				types: [...ID_BLOCKS],
				attributes: {
					blockId: {
						default: null,
						keepOnSplit: false,
						parseHTML: (element) => element.getAttribute("data-block-id"),
						renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
					},
					extraAttrs: {
						default: null,
						keepOnSplit: false,
						parseHTML: (element) => pastedBlockAttrs(parseJsonAttr(element.getAttribute("data-extra-attrs"))),
						renderHTML: (attributes) =>
							attributes.extraAttrs ? { "data-extra-attrs": JSON.stringify(attributes.extraAttrs) } : {},
					},
				},
			},
		];
	},
	addProseMirrorPlugins() {
		return [
			new Plugin({
				key: new PluginKey("montiUniqueBlockId"),
				appendTransaction(transactions, oldState, newState) {
					if (!transactions.some((tr) => tr.docChanged)) return null;
					const taken = blockIdsIn(newState.doc);
					const { ids: seen, positions: kept } = keptBlocks(transactions, oldState, newState);
					const tr = newState.tr;
					newState.doc.descendants((node, pos) => {
						if (!ID_BLOCKS.has(node.type.name) || kept.has(pos)) return;
						const id = idOf(node);
						if (id !== null && !seen.has(id)) {
							seen.add(id);
							return;
						}
						const next = newBlockId(taken);
						taken.add(next);
						seen.add(next);
						// 속성만 바꾼다. 이미지 같은 낱개 블록을 새 노드로 갈면 고른 상태가 풀린다.
						tr.setNodeAttribute(pos, "blockId", next);
					});
					return tr.docChanged ? tr.setMeta("addToHistory", false) : null;
				},
			}),
		];
	},
});
