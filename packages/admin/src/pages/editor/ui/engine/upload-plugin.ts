import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";

type UploadMark = { add: { id: string; pos: number; dom: HTMLElement } } | { remove: string };

const uploadsKey = new PluginKey<DecorationSet>("montiUploads");

const marksOf = (set: DecorationSet | undefined, id: string) =>
	set?.find(undefined, undefined, (spec) => spec.uploadId === id) ?? [];

/** 올리는 파일의 자리를 본문에 표시하거나 거둔다. */
export function markUpload(tr: Transaction, mark: UploadMark): Transaction {
	return tr.setMeta(uploadsKey, mark);
}

/** 올리는 파일의 지금 자리. 그 자리의 글이 지워졌으면 없다. */
export function uploadPos(state: EditorState, id: string): number | null {
	return marksOf(uploadsKey.getState(state), id)[0]?.from ?? null;
}

/**
 * 올리는 중인 파일이 서는 자리. 문서가 아니라 문서 위의 표시라서, 올리는 동안 저장해도 빈 블록이 남지 않고 되돌리기에도 걸리지 않는다.
 */
export const UploadPlaces = Extension.create({
	name: "montiUploads",
	addProseMirrorPlugins() {
		return [
			new Plugin<DecorationSet>({
				key: uploadsKey,
				state: {
					init: () => DecorationSet.empty,
					apply(tr, was) {
						const set = was.map(tr.mapping, tr.doc);
						const mark: UploadMark | undefined = tr.getMeta(uploadsKey);
						if (!mark) return set;
						if ("remove" in mark) return set.remove(marksOf(set, mark.remove));
						const { id, pos, dom } = mark.add;
						const spec = { key: id, uploadId: id, side: 1, ignoreSelection: true, stopEvent: () => true };
						return set.add(tr.doc, [Decoration.widget(pos, dom, spec)]);
					},
				},
				props: { decorations: (state) => uploadsKey.getState(state) },
			}),
		];
	},
});
