import { useLayoutEffect, useRef } from "react";

/** 편집 칸(`content`)을 감싼 요소만 남기고, 사이트 컴포넌트가 그린 나머지는 고칠 수 없게 한다. */
function lockAround(root: Element, content: Element | null): void {
	for (const child of root.children) {
		if (child === content) continue;
		const holdsContent = child.contains(content) && content !== null;
		child.toggleAttribute("data-monti-locked", !holdsContent);
		if (!holdsContent) child.setAttribute("contenteditable", "false");
		else {
			child.removeAttribute("contenteditable");
			lockAround(child, content);
		}
	}
}

/** 사이트 컴포넌트가 스스로 다시 그려도 편집 칸(`contentSelector`) 밖은 고칠 수 없게 지킨다. 돌려준 ref를 컴포넌트를 감싼 요소에 건다. */
export function useLockedChrome<T extends HTMLElement>(contentSelector: string) {
	const root = useRef<T>(null);
	useLayoutEffect(() => {
		const box = root.current;
		if (!box) return;
		const lock = () => lockAround(box, box.querySelector(contentSelector));
		lock();
		const watch = new MutationObserver((changes) => {
			const content = box.querySelector(contentSelector);
			if (changes.some(({ target }) => !content?.contains(target))) lock();
		});
		watch.observe(box, { childList: true, subtree: true });
		return () => watch.disconnect();
	}, [contentSelector]);
	return root;
}
