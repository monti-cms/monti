import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import { BLOCK_ID_TYPES, collectRawIds, renewChildIds } from "../../model/block-ids.ts";
import { type BlockRegistry, customNodeName, NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { pastedBlockAttrs } from "../../model/pasted-block.ts";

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

/** 문서에 이미 있는 블록 id. 원형 보존 블록 안쪽 블록의 id도 모은다. */
export function blockIdsIn(doc: ProseMirrorNode): Set<string> {
	const ids = new Set<string>();
	doc.descendants((node) => {
		const id = idOf(node);
		if (id) ids.add(id);
		if (node.type.name === "montiRawBlock" && node.attrs.raw) collectRawIds(node.attrs.raw as Block, ids);
	});
	return ids;
}

/** `taken`에 없는 새 블록 id를 받아 `taken`에 넣는다. */
function claim(taken: Set<string>): string {
	const id = newBlockId(taken);
	taken.add(id);
	return id;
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
function keptBlocks(
	types: ReadonlySet<string>,
	transactions: readonly Transaction[],
	oldState: EditorState,
	newState: EditorState,
) {
	const ids = new Set<string>();
	const positions = new Set<number>();
	oldState.doc.descendants((node, pos) => {
		const id = idOf(node);
		if (!types.has(node.type.name) || id === null || ids.has(id)) return;
		const at = mapThrough(transactions, pos);
		const now = at === null ? null : newState.doc.nodeAt(at);
		if (at === null || now?.type.name !== node.type.name || now.attrs.blockId !== id) return;
		ids.add(id);
		positions.add(at);
	});
	return { ids, positions };
}

/** 내장 블록과 등록된 맞춤 블록의 편집 노드 이름. */
const idTypes = (registry: BlockRegistry): ReadonlySet<string> =>
	new Set([...BLOCK_ID_TYPES, ...[...registry.values()].map(customNodeName)]);

/**
 * 편집기의 모든 상태에서 블록은 비어 있지 않고 겹치지 않는 id를 갖는다. 처음 상태는 변환기(`docToTiptap`)가, 그 뒤는 이 플러그인이 블록이
 * 생긴 같은 상태 갱신 안에서 지킨다. 그래서 한글 조합 중인 블록은 이미 id가 있고, 여기서 그 블록의 속성을 바꿀 일이 없다(속성이 바뀌면 화면
 * 요소가 갈려 조합이 끊긴다).
 */
export function uniqueBlockIds(registry: BlockRegistry): Plugin {
	const types = idTypes(registry);
	return new Plugin({
		key: new PluginKey("montiUniqueBlockId"),
		appendTransaction(transactions, oldState, newState) {
			if (!transactions.some((tr) => tr.docChanged)) return null;
			const taken = blockIdsIn(newState.doc);
			const { ids: seen, positions: kept } = keptBlocks(types, transactions, oldState, newState);
			const tr = newState.tr;
			newState.doc.descendants((node, pos) => {
				if (!types.has(node.type.name) || kept.has(pos)) return;
				const id = idOf(node);
				if (id !== null && !seen.has(id)) {
					seen.add(id);
					return;
				}
				const next = claim(taken);
				seen.add(next);
				// 속성만 바꾼다. 이미지 같은 낱개 블록을 새 노드로 갈면 고른 상태가 풀린다.
				tr.setNodeAttribute(pos, "blockId", next);
				if (node.type.name === "montiRawBlock" && node.attrs.raw) {
					// 복제·붙여넣기로 생긴 원형 보존 블록은 안쪽 블록 id도 원본과 겹친다. 저장 때 자리 순서로 매겨지지 않게 지금 새로 준다.
					tr.setNodeAttribute(
						pos,
						"raw",
						renewChildIds(node.attrs.raw as Block, () => claim(taken)),
					);
				}
			});
			return tr.docChanged ? tr.setMeta("addToHistory", false) : null;
		},
	});
}

/** Monti `Block.id`와 추가 `attrs`를 보존하고, 새로 생기거나 붙여넣어 중복된 블록에 고유 id를 부여한다. */
export const BlockIdExtension = Extension.create<{ registry: BlockRegistry }>({
	name: "montiBlockId",
	addOptions() {
		return { registry: NO_CUSTOM_BLOCKS };
	},
	addGlobalAttributes() {
		return [
			{
				types: [...idTypes(this.options.registry)],
				attributes: {
					blockId: {
						default: null,
						keepOnSplit: false,
						parseHTML: (element) => element.getAttribute("data-block-id"),
						renderHTML: (attributes) => (attributes.blockId ? { "data-block-id": String(attributes.blockId) } : {}),
					},
				},
			},
			{
				// 맞춤 블록은 속성을 제 노드에 통째로 담는다(`custom-nodes.ts`).
				types: [...BLOCK_ID_TYPES],
				attributes: {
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
		return [uniqueBlockIds(this.options.registry)];
	},
});
