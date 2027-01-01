import { redoDepth, undoDepth } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/react";
import { type RefObject, useEffect, useImperativeHandle } from "react";
import type { Block } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { deleteBlock } from "./block-transforms.ts";
import { insertBodyBlocks } from "./insert-body-blocks.ts";
import { type PutSource, putSourceBlock } from "./put-source-block.ts";
import { useOverwriteUndo } from "./use-overwrite-undo.ts";

// 편집 화면이 본문 밖에서 본문을 부리고 살피는 길.

export interface BodyEditorHandle {
	focusStart: () => void;
	undo: () => void;
	redo: () => void;
	deleteBlock: (blockId: string) => boolean;
	/** 원문 블록을 그대로 넣거나 번역 블록을 덮어쓰고, 그 번역 블록 `id`를 돌려준다. 덮어쓴 것을 되돌리면 `onUndone`을 부른다. */
	putSourceBlock: (input: PutSource, onUndone: () => void) => string | null;
	/** 플러그인이 건넨 블록들을 현재 커서 자리에 단일 되돌리기 단위로 넣는다. */
	insertBlocks: (blocks: readonly Block[]) => boolean;
}

/** 본문에서 되돌리거나 다시 실행할 것이 있는지. */
export interface BodyHistory {
	canUndo: boolean;
	canRedo: boolean;
}

/** 되돌리기 이력이 생기거나 비는 때만 알린다. */
export function useHistoryReport(editor: Editor | null, onChange: ((next: BodyHistory) => void) | undefined) {
	useEffect(() => {
		if (!editor || !onChange) return;
		let last = "";
		const report = () => {
			const next = { canUndo: undoDepth(editor.state) > 0, canRedo: redoDepth(editor.state) > 0 };
			const key = `${next.canUndo},${next.canRedo}`;
			if (key === last) return;
			last = key;
			onChange(next);
		};
		report();
		editor.on("transaction", report);
		return () => {
			editor.off("transaction", report);
		};
	}, [editor, onChange]);
}

/** `id` 블록과, 그것만 담은 바깥 블록을 지운다. */
function deleteById(editor: Editor, id: string): boolean {
	let found: number | null = null;
	editor.state.doc.descendants((node, pos) => {
		if (found === null && node.attrs.blockId === id) found = pos;
		return found === null;
	});
	if (found === null) return false;
	const at: number = found;
	return editor.commands.command(({ tr }) => {
		deleteBlock(tr, at);
		return true;
	});
}

/** 편집 화면이 쥐는 본문의 손잡이. */
export function useBodyHandle(
	editor: Editor | null,
	site: SiteRegistry,
	handleRef: RefObject<BodyEditorHandle | null> | undefined,
) {
	const onOverwriteUndone = useOverwriteUndo(editor);
	useImperativeHandle(
		handleRef,
		() => ({
			focusStart: () => editor?.commands.focus("start"),
			undo: () => editor?.chain().focus().undo().run(),
			redo: () => editor?.chain().focus().redo().run(),
			deleteBlock: (blockId) => (editor ? deleteById(editor, blockId) : false),
			putSourceBlock: (input, onUndone) => {
				const put = editor ? putSourceBlock(editor, site, input) : null;
				if (put !== null && put === input.targetId) onOverwriteUndone(onUndone);
				return put;
			},
			insertBlocks: (blocks) => (editor ? insertBodyBlocks(editor, site, blocks) : false),
		}),
		[editor, site, onOverwriteUndone],
	);
}
