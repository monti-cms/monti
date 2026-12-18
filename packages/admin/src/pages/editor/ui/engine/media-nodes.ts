import { NodeSelection, Selection } from "@tiptap/pm/state";
import { type Editor, Node, ReactNodeViewRenderer } from "@tiptap/react";
import type { MediaItem } from "../../../../data/types.ts";
import { MEDIA_ATTRS, type MediaBlockType } from "../../model/media-adapter.ts";
import { safePastedImageUrl } from "../../model/media-refs.ts";
import { pastedBlockAttrs } from "../../model/pasted-block.ts";
import { insertBlocks, removeBlock } from "./block-edits.ts";
import { parseJsonAttr } from "./block-id.ts";
import { editBody } from "./body-host.tsx";
import { FileView } from "./file-view.tsx";
import { ImageView } from "./image-view.tsx";

/** 복사할 때 블록 속성을 통째로 담는 곳. */
const copied = (type: MediaBlockType) => ({ tag: `div[data-monti-media="${type}"]`, attribute: "data-monti-attrs" });

/** 복사해 온 블록 속성. 위험한 주소와 UUID가 아닌 미디어 id는 버리고, 그래서 가리키는 것이 없어지면 블록도 받지 않는다. */
function pastedAttrs(type: MediaBlockType, element: HTMLElement): Record<string, unknown> | false {
	const parsed = parseJsonAttr(element.getAttribute(copied(type).attribute));
	if (!parsed || typeof parsed !== "object") return false;
	const entries = Object.entries(parsed).filter(([name]) => (MEDIA_ATTRS[type] as readonly string[]).includes(name));
	const address = type === "image" ? "src" : "url";
	const safe = entries.filter(([name, value]) => name !== address || safePastedImageUrl(String(value)) !== undefined);
	const attrs = pastedBlockAttrs(Object.fromEntries(safe)) ?? {};
	const lost = "mediaId" in parsed && attrs.mediaId === undefined && attrs[address] === undefined;
	return lost ? false : attrs;
}

/** 고른 블록을 놓고 가까운 글로 커서를 옮긴다. */
function leaveBlock(editor: Editor, name: string): boolean {
	const { selection, doc } = editor.state;
	if (!(selection instanceof NodeSelection) || selection.node.type.name !== name) return false;
	const below = Selection.findFrom(doc.resolve(selection.to), 1, true);
	const text = below ?? Selection.findFrom(doc.resolve(selection.from), -1, true);
	if (text) editor.view.dispatch(editor.state.tr.setSelection(text));
	else editor.commands.blur();
	return true;
}

function mediaNode(type: MediaBlockType) {
	return Node.create({
		name: type,
		group: "block",
		atom: true,
		selectable: true,
		draggable: false,
		addAttributes() {
			return Object.fromEntries(
				MEDIA_ATTRS[type].map((name) => [name, { default: null, rendered: false, parseHTML: () => null }]),
			);
		},
		parseHTML() {
			const own = { tag: copied(type).tag, getAttrs: (element: HTMLElement) => pastedAttrs(type, element) };
			if (type === "file") return [own];
			const pasted = (element: HTMLElement) => {
				const src = safePastedImageUrl(element.getAttribute("src"));
				return src ? { src, alt: element.getAttribute("alt") } : false;
			};
			return [own, { tag: "img[src]", getAttrs: pasted }];
		},
		renderHTML({ HTMLAttributes, node }) {
			const attrs = Object.fromEntries(
				MEDIA_ATTRS[type].flatMap((name) => (node.attrs[name] === null ? [] : [[name, node.attrs[name]]])),
			);
			return ["div", { ...HTMLAttributes, "data-monti-media": type, [copied(type).attribute]: JSON.stringify(attrs) }];
		},
		addNodeView() {
			return ReactNodeViewRenderer(type === "image" ? ImageView : FileView);
		},
		addKeyboardShortcuts() {
			return {
				Escape: () => leaveBlock(this.editor as Editor, type),
				Backspace: () => {
					const { selection } = this.editor.state;
					if (!(selection instanceof NodeSelection) || selection.node.type.name !== type) return false;
					return this.editor.commands.command(({ tr }) => {
						removeBlock(tr, selection.from);
						return true;
					});
				},
			};
		},
	});
}

export const MontiImage = mediaNode("image");
export const MontiFile = mediaNode("file");

/** 커서 자리에 고른 미디어의 블록들을 고른 차례대로 넣는다. 되돌리기 한 번에 모두 빠진다. */
export function insertMedia(editor: Editor, type: MediaBlockType, items: readonly MediaItem[]): void {
	const nodes = items.flatMap((item) => editor.schema.nodes[type]?.create({ mediaId: item.id }) ?? []);
	editBody(editor, (tr) => insertBlocks(tr, nodes));
}
