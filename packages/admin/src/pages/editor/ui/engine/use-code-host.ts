import { type ReactNodeViewProps, useEditorState } from "@tiptap/react";
import { useMemo, useRef } from "react";
import type { Block } from "../../../../data/types.ts";
import type { EditorCodeBlockProps } from "../../../../shared/lib/editor-code-block.ts";
import { blockTypeOf } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import { codeMarkTypes } from "../../model/mark-registry.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { useBodyHost } from "./body-host.tsx";
import { activeCodeMarks, codeActions } from "./code-edits.ts";
import { codeSpotOf, selectionIn } from "./code-rewrite.ts";

const NO_MARKS: EditorCodeBlockProps["activeMarks"] = {};

/** 본문의 코드 블록 하나가 사이트의 `codeEditor`에 넘기는 것. 고치는 함수들은 블록이 서 있는 동안 바뀌지 않는다. */
export function useCodeHost({
	editor,
	node,
	getPos,
	selected,
}: ReactNodeViewProps): Omit<EditorCodeBlockProps, "children"> {
	const { readOnly, marks } = useBodyHost();
	const live = useRef({ readOnly, marks, getPos });
	live.current = { readOnly, marks, getPos };
	const actions = useMemo(() => codeActions(editor, () => live.current), [editor]);
	const allowedCodeMarks = useMemo(() => codeMarkTypes(marks), [marks]);
	const block = useMemo(() => nodeToBlock(node.toJSON() as TiptapNode) as Block, [node]);
	const place = useEditorState({
		editor,
		selector: ({ editor: { state } }) => {
			const spot = codeSpotOf(state, live.current.getPos());
			if (!spot) return { parentType: null, selection: null, activeMarks: NO_MARKS };
			const parentType = blockTypeOf(state.doc.resolve(spot.pos).parent.type.name);
			const range = live.current.readOnly ? null : selectionIn(state, spot);
			if (!range) return { parentType, selection: null, activeMarks: NO_MARKS };
			const start = spot.pos + 1;
			return {
				parentType,
				selection: { from: range.from - start, to: range.to - start },
				activeMarks: activeCodeMarks(state, range, live.current.marks),
			};
		},
	});
	return {
		...actions,
		...place,
		block,
		code: node.textContent,
		allowedCodeMarks,
		readOnly,
		selected: selected && !readOnly,
	};
}
