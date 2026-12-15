import type { Anchor, Spot } from "@monti-cms/ui";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { isInlineOnly } from "./block-edits.ts";

/** 친 슬래시 명령: 지울 범위와 `/` 뒤에 친 글. */
export interface SlashCommand {
	from: number;
	to: number;
	query: string;
}

/** 커서 바로 앞의 `/…`. 줄 처음이나 공백 뒤에서만 명령으로 본다. 코드 · 표 칸 · 각주에서는 글자다. */
export function detectSlash({ selection }: EditorState): SlashCommand | null {
	const { $from, empty, from } = selection;
	if (!empty || !$from.parent.isTextblock || isInlineOnly($from)) return null;
	const before = $from.parent.textBetween(0, $from.parentOffset, undefined, (leaf) =>
		leaf.type.name === "hardBreak" ? "\n" : "￼",
	);
	const typed = /(?:^|\s)(\/([^\s/]*))$/.exec(before);
	if (!typed) return null;
	const [, command = "", query = ""] = typed;
	return { from: from - command.length, to: from, query };
}

/** 본문 `from`~`to` 글자가 화면에서 차지하는 자리. 여러 줄이면 첫 줄 왼쪽에서 시작하는 너비 없는 상자다. */
export function textAnchor(view: EditorView, from: number, to = from): Anchor {
	const spot = (): Spot => {
		const { size } = view.state.doc.content;
		const start = view.coordsAtPos(Math.min(from, size), 1);
		const end = view.coordsAtPos(Math.min(to, size), -1);
		const oneLine = end.top < start.bottom;
		return {
			left: start.left,
			top: start.top,
			width: oneLine ? Math.max(0, end.left - start.left) : 0,
			height: Math.max(0, end.bottom - start.top),
		};
	};
	return { spot, context: view.dom };
}
