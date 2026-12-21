import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";

// 원문이 지워진 번역 블록에 `data-orphan-block`을 붙인다. 오류 상자의 모양은 `editor.css`가 맡는다.

interface OrphanState {
	ids: ReadonlySet<string>;
	decorations: DecorationSet;
}

export const orphanBlocksKey = new PluginKey<OrphanState>("montiOrphanBlocks");

function decorate(doc: ProseMirrorNode, ids: ReadonlySet<string>): DecorationSet {
	if (ids.size === 0) return DecorationSet.empty;
	const found: Decoration[] = [];
	doc.descendants((node, pos) => {
		const id = node.attrs.blockId;
		if (typeof id === "string" && ids.has(id)) {
			found.push(Decoration.node(pos, pos + node.nodeSize, { "data-orphan-block": "" }));
		}
	});
	return DecorationSet.create(doc, found);
}

/** 원문 삭제된 번역 블록 표시. 블록 `id`는 `orphanBlocksKey`의 메타로 받는다. */
export const OrphanBlocks = Extension.create({
	name: "montiOrphanBlocks",
	addProseMirrorPlugins() {
		return [
			new Plugin<OrphanState>({
				key: orphanBlocksKey,
				state: {
					init: () => ({ ids: new Set(), decorations: DecorationSet.empty }),
					apply(tr, prev, _old, state) {
						const ids = tr.getMeta(orphanBlocksKey) as ReadonlySet<string> | undefined;
						if (ids) return { ids, decorations: decorate(state.doc, ids) };
						return tr.docChanged ? { ids: prev.ids, decorations: decorate(state.doc, prev.ids) } : prev;
					},
				},
				props: { decorations: (state) => orphanBlocksKey.getState(state)?.decorations },
			}),
		];
	},
});
