import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import { blockSpot, bodyEnd, isInlineOnly } from "./block-edits.ts";

/** 올리는 파일 하나가 설 자리와 그 모습. */
interface UploadPlace {
	id: string;
	pos: number;
	dom: HTMLElement;
}

type UploadMark = { add: UploadPlace } | { remove: string };

interface Uploads {
	places: readonly UploadPlace[];
	shown: DecorationSet;
}

const uploadsKey = new PluginKey<Uploads>("montiUploads");

/** 올리는 파일의 자리를 본문에 표시하거나 거둔다. */
export function markUpload(tr: Transaction, mark: UploadMark): Transaction {
	return tr.setMeta(uploadsKey, mark);
}

/** 올리는 파일의 지금 자리. 거둔 뒤에는 없다. */
export function uploadPos(state: EditorState, id: string): number | null {
	return uploadsKey.getState(state)?.places.find((place) => place.id === id)?.pos ?? null;
}

/** 곁의 글이 지워지거나 합쳐져 글 안으로 들어간 자리를 블록 사이로 되돌린다. */
function betweenBlocks(doc: ProseMirrorNode, pos: number): number {
	const $at = doc.resolve(pos);
	const { image } = doc.type.schema.nodes;
	if (!image || !($at.parent.isTextblock || isInlineOnly($at))) return Math.min(pos, bodyEnd(doc));
	return blockSpot($at, image);
}

function show(doc: ProseMirrorNode, places: readonly UploadPlace[]): Uploads {
	const widgets = places.map(({ id, pos, dom }) =>
		Decoration.widget(pos, dom, { key: id, side: 1, ignoreSelection: true, stopEvent: () => true }),
	);
	return { places, shown: DecorationSet.create(doc, widgets) };
}

/**
 * 올리는 중인 파일이 서는 자리. 문서가 아니라 문서 위의 표시라서, 올리는 동안 저장해도 빈 블록이 남지 않고 되돌리기에도 걸리지 않는다.
 * 곁의 블록을 고치거나 지워도 자리는 남는다: 이미 미디어에 올라간 파일이 글에서만 사라지면 안 된다.
 */
export const UploadPlaces = Extension.create({
	name: "montiUploads",
	addProseMirrorPlugins() {
		return [
			new Plugin<Uploads>({
				key: uploadsKey,
				state: {
					init: (_config, { doc }) => show(doc, []),
					apply(tr, was) {
						const mark: UploadMark | undefined = tr.getMeta(uploadsKey);
						if (!mark && (!tr.docChanged || was.places.length === 0)) return was;
						const moved = was.places.map((place) => ({
							...place,
							pos: betweenBlocks(tr.doc, tr.mapping.map(place.pos)),
						}));
						if (!mark) return show(tr.doc, moved);
						if ("add" in mark) return show(tr.doc, [...moved, mark.add]);
						return show(
							tr.doc,
							moved.filter((place) => place.id !== mark.remove),
						);
					},
				},
				props: { decorations: (state) => uploadsKey.getState(state)?.shown },
			}),
		];
	},
});
