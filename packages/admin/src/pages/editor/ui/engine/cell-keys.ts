import type { Editor } from "@tiptap/react";

/**
 * 표 칸과 각주처럼 글줄만 담는 칸의 글쇠. `Enter`는 줄바꿈이고, 칸의 처음과 끝에서 지우면 옆 칸과 합치지 않고 멈춘다.
 */
export function cellKeys(name: "tableCell" | "footnote") {
	const inside = (editor: Editor) => editor.state.selection.$from.parent.type.name === name;
	const breakLine = ({ editor }: { editor: Editor }) => {
		const { hardBreak } = editor.schema.nodes;
		if (!inside(editor) || !hardBreak) return false;
		return editor.commands.command(({ tr }) => {
			tr.replaceSelectionWith(hardBreak.create()).scrollIntoView();
			return true;
		});
	};
	const stopAt =
		(edge: "start" | "end") =>
		({ editor }: { editor: Editor }) => {
			const { empty, $from } = editor.state.selection;
			return empty && inside(editor) && $from.parentOffset === (edge === "start" ? 0 : $from.parent.content.size);
		};
	return {
		Enter: breakLine,
		"Shift-Enter": breakLine,
		Backspace: stopAt("start"),
		Delete: stopAt("end"),
	};
}
