import type { BlockBarPlaceProps } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useLayoutEffect, useRef, useState } from "react";
import { blockBox } from "./block-spots.ts";

type Placement = NonNullable<BlockBarPlaceProps["placement"]>;

/** 막대와 블록 가장자리의 사이(`BlockBarPlace`의 8px). 막대보다 낮은 블록에서는 세로 가운데에 선다. */
const GAP = 8;

/** 글자가 아니어도 막대가 가리면 안 되는 것. */
const SOLID = "img, svg, canvas, video, iframe, input, textarea, button";

/** `root` 안에 글자와 그림이 실제로 그려진 자리들. */
function inkIn(root: Element): DOMRect[] {
	const found: DOMRect[] = [];
	const range = document.createRange();
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode;
		if (node instanceof Element) {
			if (node.matches(SOLID)) found.push(node.getBoundingClientRect());
		} else if (node.textContent?.trim()) {
			range.selectNodeContents(node);
			found.push(...range.getClientRects());
		}
	}
	return found;
}

/** 글을 가리지 않고 막대가 설 자리: 블록 안 오른쪽 위, 오른쪽 아래, 블록 위. 모두 막혔으면 앞 문단이 아니라 제 블록에 겹친다. */
function freePlace({ view }: Editor, pos: number, bar: DOMRect): Placement {
	const box = blockBox(view, pos);
	const element = view.nodeDOM(pos);
	const top = [...view.dom.children].find((child) => child.contains(element));
	if (!top) return "inset-top-right";
	const before = top.previousElementSibling;
	const ink = [before, top].flatMap((each) => (each ? inkIn(each) : []));
	const inset = Math.min(GAP, (box.height - bar.height) / 2);
	const tops: [Placement, number][] = [
		["inset-top-right", box.top + inset],
		["inset-bottom-right", box.top + box.height - inset - bar.height],
		// 본문 첫 블록의 위는 글 제목이다.
		...(before ? [["above", box.top - GAP - bar.height] satisfies [Placement, number]] : []),
	];
	const left = box.left + box.width - GAP - bar.width;
	const isFree = ([, y]: [Placement, number]) =>
		ink.every(
			(rect) =>
				rect.width === 0 ||
				rect.bottom <= y ||
				rect.top >= y + bar.height ||
				rect.right <= left ||
				rect.left >= left + GAP + bar.width,
		);
	return tops.find(isFree)?.[0] ?? "inset-top-right";
}

/** `pos` 블록의 막대가 설 자리와, 막대를 재려고 감싸는 요소의 ref. 막대가 연 창에서 고치는 동안에는 자리를 옮기지 않는다. */
export function useBarPlace(editor: Editor, pos: number | null): [Placement, (bar: HTMLElement | null) => void] {
	const [bar, setBar] = useState<HTMLElement | null>(null);
	const [placement, setPlacement] = useState<Placement>("inset-top-right");
	const measured = useRef<number | null>(null);
	useLayoutEffect(() => {
		if (!bar || pos === null || (measured.current === pos && !editor.view.hasFocus())) return;
		measured.current = pos;
		setPlacement(freePlace(editor, pos, bar.getBoundingClientRect()));
	});
	return [placement, setBar];
}
