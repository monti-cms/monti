import type { ReactNodeViewProps } from "@tiptap/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { EditorCodeBlockProps } from "../../../../shared/lib/editor-code-block.ts";
import { paintBlock } from "./code-edits.ts";

// 사이트의 코드 편집기와 본문의 장식 사이. 끊긴 편집기가 남긴 장식은 치우고, 늦게 보낸 장식은 버린다.

/** 코드 블록 하나와 지금 이어진 편집기(`site`). 이어질 때마다 새로 만들어, 같은 편집기가 다시 이어져도 앞의 것과 갈린다. */
export interface CodePaintLink {
	setDecorations: EditorCodeBlockProps["setDecorations"];
	/** 편집기가 그리지 못하는 동안 끊어 두고(`true`), 다시 잇는다(`false`). */
	suspend: (isSuspended: boolean) => void;
}

export function useCodePaintLink({ editor, getPos }: ReactNodeViewProps, site: unknown): CodePaintLink {
	const link = useMemo(() => ({ site, isSuspended: false }), [site]);
	const live = useRef({ link, getPos });
	live.current = { link, getPos };
	/** 남아 있는 장식을 그린 연결. */
	const painter = useRef<typeof link>(null);

	const clear = useCallback(() => {
		painter.current = null;
		paintBlock(editor, live.current.getPos(), []);
	}, [editor]);
	useLayoutEffect(() => {
		if (painter.current && painter.current !== link) clear();
	}, [link, clear]);

	return useMemo(
		() => ({
			setDecorations: (...given) => {
				if (live.current.link !== link || link.isSuspended) return;
				painter.current = link;
				paintBlock(editor, live.current.getPos(), ...given);
			},
			suspend: (isSuspended) => {
				link.isSuspended = isSuspended;
				if (isSuspended) clear();
			},
		}),
		[editor, link, clear],
	);
}

/** 이 컴포넌트가 서 있는 동안 `link`를 끊어 둔다. */
export function useSuspended({ suspend }: CodePaintLink): void {
	useEffect(() => {
		suspend(true);
		return () => suspend(false);
	}, [suspend]);
}
