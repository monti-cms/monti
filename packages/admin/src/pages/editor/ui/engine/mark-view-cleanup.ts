import type { EditorView } from "@tiptap/pm/view";
import type { ReactMarkView } from "@tiptap/react";

// TipTap의 마크 뷰는 사라질 때 React로 그린 것을 치우지 않는다. ProseMirror가 알리는 때(`destroy`)만 믿고 치울 수도 없다. 한글을
// 조합하는 동안에는 `destroy`를 부른 뒤에도 그 DOM에서 글자를 이어 받고, 새로 만든 뷰를 `destroy` 없이 버리기도 한다.

interface Kept {
	view: ReactMarkView;
	/** ProseMirror가 다 썼다고 알렸는지. */
	released: boolean;
}

/** 조합이 끝났는지 다시 볼 때까지(ms). ProseMirror는 조합이 끝나고 20ms 뒤에 DOM을 정리한다. */
const RECHECK_MS = 100;

const keptIn = new WeakMap<EditorView, Set<Kept>>();
const waiting = new WeakSet<EditorView>();

/** 본문에서 빠진 뷰를 치운다. 편집기가 닫혔으면 모두 치운다. 다 썼지만 아직 본문에 있는 것은 조합이 이어지는 DOM이므로 나중에 다시 본다. */
function sweep(editorView: EditorView, kept: Set<Kept>): void {
	for (const each of kept) {
		const { element } = each.view.renderer;
		const isGone = element.parentNode === null || (each.released && !editorView.dom.contains(element));
		if (!isGone && !editorView.isDestroyed) continue;
		kept.delete(each);
		each.view.renderer.destroy();
	}
	if ([...kept].some(({ released }) => released)) sweepLater(editorView, kept);
}

function sweepLater(editorView: EditorView, kept: Set<Kept>): void {
	if (waiting.has(editorView)) return;
	waiting.add(editorView);
	setTimeout(() => {
		waiting.delete(editorView);
		sweep(editorView, kept);
	}, RECHECK_MS);
}

/** 마크 뷰가 본문에서 빠지면 React로 그린 것도 치우게 한다. */
export function cleanedUp(view: ReactMarkView, editorView: EditorView): ReactMarkView {
	const kept = keptIn.get(editorView) ?? new Set();
	keptIn.set(editorView, kept);
	const mine: Kept = { view, released: false };
	kept.add(mine);
	if (editorView.composing) sweepLater(editorView, kept);
	const destroy = () => {
		mine.released = true;
		if (editorView.composing) {
			sweepLater(editorView, kept);
			return;
		}
		kept.delete(mine);
		view.renderer.destroy();
	};
	return Object.assign(view, { destroy });
}
