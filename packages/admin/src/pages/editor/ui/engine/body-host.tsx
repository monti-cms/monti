import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { createContext, useContext } from "react";
import type { MediaItem } from "../../../../data/types.ts";

/** 본문 블록이 편집 화면에 부탁하는 것. */
export interface BodyHost {
	readOnly: boolean;
	/** 미디어 피커를 연다. `image`는 이미지 전용이다. 고르지 않고 닫으면 아무 일도 없다. */
	pickMedia: (kind: "image" | "file", onPick: (item: MediaItem) => void) => void;
}

const BodyHostContext = createContext<BodyHost | null>(null);

export const BodyHostProvider = BodyHostContext.Provider;

export function useBodyHost(): BodyHost {
	const host = useContext(BodyHostContext);
	if (host === null) throw new Error("BodyEditor 안에서만 쓸 수 있다");
	return host;
}

/** 본문을 한 번에 고치고 초점을 본문에 둔다. `edit`이 한 일은 되돌리기 한 번에 함께 되돌아온다. */
export function editBody(editor: Editor, edit: (tr: Transaction) => void, { scroll = true } = {}): void {
	editor
		.chain()
		.command(({ tr }) => {
			edit(tr);
			return true;
		})
		.focus(undefined, { scrollIntoView: scroll })
		.run();
}

/** 본문이 놓인 스크롤 칸. 본문 왼쪽 여백과 아래 빈 곳까지 담는다. */
export function canvasOf({ view }: Editor): Element {
	return view.dom.closest("[data-slot=scroll-area-viewport]") ?? view.dom;
}

/** 블록 하나의 속성만 바꾼다. 노드를 새로 갈지 않아 고른 상태가 남는다. */
export function setBlockAttrs(editor: Editor, pos: number | undefined, attrs: Record<string, unknown>): void {
	if (pos === undefined) return;
	const tr = editor.state.tr;
	for (const [name, value] of Object.entries(attrs)) tr.setNodeAttribute(pos, name, value);
	editor.view.dispatch(tr);
}
