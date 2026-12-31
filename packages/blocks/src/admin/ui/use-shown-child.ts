"use client";

import { useLayoutEffect, useRef } from "react";
import type { TabListProps } from "../../react/ui/tab-list";
import { useRevealed } from "./use-revealed";

/** 편집기가 자식 블록을 바로 담는 요소. 자식은 저마다 다른 React 포털에서 그려져 props로는 숨길 수 없다. */
const CONTENT = "[data-node-view-content-react]";

/** `shown`과 상관없이 늘 보이는 자식의 표시. */
const KEPT = "data-kept";

interface ShownChildOptions {
	/** 자식마다의 탭과 패널의 `id`. */
	idOf?: TabListProps["idOf"];
	/** `shown`과 상관없이 늘 보일 자식들의 번호. */
	kept?: readonly number[];
	/** 숨은 자식 안의 것을 보이라는 이벤트(`monti:reveal`)를 받으면 그 자식의 번호를 넘긴다. */
	onReveal: (index: number) => void;
}

/** 편집 칸의 자식 가운데 `shown`번째와 `kept`만 보인다. `idOf`가 있으면 자식마다 제 탭과 이어진 패널로 알린다. 돌려준 `ref`는 편집 칸을 감싼 요소에 걸고, `show`는 그리기를 기다리지 않고 바로 바꾼다. */
export function useShownChild<T extends HTMLElement>(shown: number, { idOf, kept = [], onReveal }: ShownChildOptions) {
	const ref = useRef<T>(null);
	const index = useRef(shown);
	// 본문에 잠깐 끼는 편집기의 표시(위젯)는 자식이 아니다.
	const blocks = () =>
		[...(ref.current?.querySelector(CONTENT)?.children ?? [])].filter(
			(each) => !each.classList.contains("ProseMirror-widget"),
		);
	const show = (next: number) => {
		index.current = next;
		for (const [at, each] of blocks().entries()) {
			each.toggleAttribute(KEPT, kept.includes(at));
			each.toggleAttribute("hidden", at !== next && !kept.includes(at));
			if (!idOf) continue;
			each.id = idOf("panel", at);
			each.role = "tabpanel";
			each.setAttribute("aria-labelledby", idOf("tab", at));
		}
	};
	useLayoutEffect(() => {
		show(shown);
		const content = ref.current?.querySelector(CONTENT);
		if (!content) return;
		// 되돌리기나 붙여넣기로 자식이 바뀌면 이 컴포넌트가 다시 그려지기 전에도 하나만 보인다.
		const watch = new MutationObserver(() => show(index.current));
		watch.observe(content, { childList: true });
		return () => watch.disconnect();
	});
	useRevealed(ref, (target) => {
		const at = blocks().findIndex((each) => each.contains(target));
		if (at === -1) return;
		show(at);
		onReveal(at);
	});
	return { ref, show };
}
