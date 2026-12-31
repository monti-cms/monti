import type { EditorState } from "@tiptap/pm/state";
import { type ReactNodeViewProps, useEditorState } from "@tiptap/react";
import { useMemo, useRef } from "react";
import type { Block } from "../../../../data/types.ts";
import type { EditorCodeBlockProps } from "../../../../shared/lib/editor-code-block.ts";
import { blockTypeOf } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import { codeMarkTypes, proseMarkTypes } from "../../model/mark-registry.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { useBodyHost } from "./body-host.tsx";
import { useBodySession } from "./body-session.tsx";
import { activeCodeMarks, type CodeEditsHost, codeActions } from "./code-edits.ts";
import { codeSpotOf, selectionIn } from "./code-rewrite.ts";
import { renderSiteMark } from "./site-mark.tsx";

const NO_MARKS: EditorCodeBlockProps["activeMarks"] = {};

/** 코드 블록이 놓인 곳과, 그 안에서 고른 자리와 거기 걸린 마크. */
function placeOf(state: EditorState, { getPos, marks, readOnly }: CodeEditsHost) {
	const spot = codeSpotOf(state, getPos());
	if (!spot) return { parentType: null, selection: null, activeMarks: NO_MARKS };
	const parentType = blockTypeOf(state.doc.resolve(spot.pos).parent.type.name);
	const range = readOnly ? null : selectionIn(state, spot);
	if (!range) return { parentType, selection: null, activeMarks: NO_MARKS };
	const start = spot.pos + 1;
	return {
		parentType,
		selection: { from: range.from - start, to: range.to - start },
		activeMarks: activeCodeMarks(state, range, marks),
	};
}

/** 본문의 코드 블록 하나가 사이트의 `codeEditor`에 넘기는 것. 고치는 함수들은 블록이 서 있는 동안 바뀌지 않는다. */
export function useCodeHost({
	editor,
	node,
	getPos,
	selected,
}: ReactNodeViewProps): Omit<EditorCodeBlockProps, "children" | "setDecorations"> {
	const { readOnly, marks } = useBodyHost();
	const body = useBodySession();
	const live = useRef({ readOnly, marks, getPos });
	live.current = { readOnly, marks, getPos };
	const actions = useMemo(() => codeActions(editor, () => live.current), [editor]);
	const allowedCodeMarks = useMemo(() => codeMarkTypes(marks), [marks]);
	const allowedProseMarks = useMemo(() => proseMarkTypes(marks), [marks]);
	const block = useMemo(() => nodeToBlock(node.toJSON() as TiptapNode) as Block, [node]);
	const place = useEditorState({ editor, selector: ({ editor: { state } }) => placeOf(state, live.current) });
	return {
		...actions,
		...place,
		block,
		code: node.textContent,
		allowedCodeMarks,
		allowedProseMarks,
		body,
		renderMark: renderSiteMark,
		readOnly,
		selected: selected && !readOnly,
	};
}
