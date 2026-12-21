import { isHistoryTransaction, undoDepth } from "@tiptap/pm/history";
import type { Editor, EditorEvents } from "@tiptap/react";
import { useCallback, useEffect, useRef } from "react";

/** 되돌리면 알려야 하는 편집 하나. */
interface Overwrite {
	/** 이 편집까지 쌓인 되돌리기의 수. 되돌리기가 이보다 줄면 이 편집을 되돌린 것이다. */
	depth: number;
	onUndone: () => void;
}

/**
 * 번역 블록을 원문으로 덮어쓴 편집을 되돌리면(상단바 `되돌리기` · `⌘Z`) 알린다. 돌려받은 함수를 덮어쓴 바로 뒤에 부른다.
 * 알릴 때는 되돌린 본문이 이미 초안에 들어가 있다(`onUpdate`가 먼저 돈다).
 */
export function useOverwriteUndo(editor: Editor | null) {
	const overwrites = useRef<Overwrite[]>([]);
	useEffect(() => {
		if (!editor) return;
		let last = undoDepth(editor.state);
		const follow = ({ transaction }: EditorEvents["update"]) => {
			const depth = undoDepth(editor.state);
			const undone = isHistoryTransaction(transaction) && depth < last;
			// 이력이 가득 차면 편집 하나가 더해지며 오래된 것들이 버려진다. 남은 편집의 자리도 그만큼 당긴다.
			const shift = !undone && depth < last ? last + 1 - depth : 0;
			last = depth;
			const held = overwrites.current.map((item) => ({ ...item, depth: item.depth - shift }));
			overwrites.current = held.filter((item) => item.depth > 0 && item.depth <= depth);
			if (undone) for (const item of held) if (item.depth > depth) item.onUndone();
		};
		editor.on("update", follow);
		return () => {
			editor.off("update", follow);
		};
	}, [editor]);
	return useCallback(
		(onUndone: () => void) => {
			if (editor) overwrites.current.push({ depth: undoDepth(editor.state), onUndone });
		},
		[editor],
	);
}
