import type { Editor } from "@tiptap/react";
import { useEffect, useState } from "react";

/** 요소의 지금 너비(px). 크기가 바뀌면 다시 잰다. */
export function useWidth(element: Element | null): number {
	const [width, setWidth] = useState(0);
	useEffect(() => {
		if (!element) return;
		const measure = () => setWidth(element.getBoundingClientRect().width);
		measure();
		const watch = new ResizeObserver(measure);
		watch.observe(element);
		return () => watch.disconnect();
	}, [element]);
	return width;
}

/**
 * 포인터가 가리키는 표. 손잡이들은 표 바깥 여백에 있으므로, 표를 벗어나도 다른 블록을 가리키기 전까지는 그 표다.
 */
export function useHoveredTable(editor: Editor): HTMLTableElement | null {
	const [table, setTable] = useState<HTMLTableElement | null>(null);
	useEffect(() => {
		const root = editor.view.dom;
		const onPointerOver = ({ target }: PointerEvent) => {
			if (target instanceof Element && target !== root) setTable(target.closest("table"));
		};
		root.addEventListener("pointerover", onPointerOver);
		return () => root.removeEventListener("pointerover", onPointerOver);
	}, [editor]);
	return table?.isConnected ? table : null;
}
