import { keydownHandler } from "@tiptap/pm/keymap";
import { NodeSelection, Plugin, Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { removeBlock } from "./block-edits.ts";

/** 고른 블록을 놓고 가까운 글로 커서를 옮긴다. */
function leaveBlock(editor: Editor, { from, to }: NodeSelection): void {
	const { state, view } = editor;
	const below = Selection.findFrom(state.doc.resolve(to), 1, true);
	const text = below ?? Selection.findFrom(state.doc.resolve(from), -1, true);
	if (text) view.dispatch(state.tr.setSelection(text));
	else editor.commands.blur();
}

/** 통째로 고른 `name` 블록의 글쇠: Escape는 블록을 놓고, Backspace는 지운다. 한글을 조합하는 동안의 글쇠는 받지 않는다. */
export function wholeBlockKeys(editor: Editor, name: string): Plugin {
	const onBlock = (act: (selection: NodeSelection) => void) => () => {
		const { selection } = editor.state;
		if (!(selection instanceof NodeSelection) || selection.node.type.name !== name) return false;
		act(selection);
		return true;
	};
	const press = keydownHandler({
		Escape: onBlock((selection) => leaveBlock(editor, selection)),
		Backspace: onBlock(({ from }) =>
			editor.commands.command(({ tr }) => {
				removeBlock(tr, from);
				return true;
			}),
		),
	});
	return new Plugin({ props: { handleKeyDown: (view, event) => !isComposingKey(event) && press(view, event) } });
}
