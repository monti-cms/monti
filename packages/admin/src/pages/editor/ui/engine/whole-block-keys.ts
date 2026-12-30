import { NodeSelection, Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { removeBlock } from "./block-edits.ts";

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

/** 통째로 고른 `name` 블록의 글쇠: Escape는 블록을 놓고, Backspace는 지운다. */
export const wholeBlockKeys = (editor: Editor, name: string) => ({
	Escape: () => leaveBlock(editor, name),
	Backspace: () => {
		const { selection } = editor.state;
		if (!(selection instanceof NodeSelection) || selection.node.type.name !== name) return false;
		return editor.commands.command(({ tr }) => {
			removeBlock(tr, selection.from);
			return true;
		});
	},
});
