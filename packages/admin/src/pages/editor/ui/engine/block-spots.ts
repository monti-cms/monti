import type { Spot } from "@monti-cms/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { isItem } from "./block-edits.ts";
import { isList } from "./block-transforms.ts";

// 손잡이가 붙는 블록: 본문에 바로 놓인 블록, 목록이면 그 안의 항목 하나하나. 각주에는 붙지 않는다.

/** 표 왼쪽에서 행 손잡이가 쓰는 너비(px). 블록 손잡이는 그 왼쪽에 선다. */
const TABLE_LANE = 22;

/** 손잡이가 붙는 블록들의 자리. 항목 안에 목록이 있으면 그 항목들도 따로 센다. */
export function blockPositions(doc: ProseMirrorNode): number[] {
	const found: number[] = [];
	doc.descendants((node, pos, parent) => {
		if (node.type.name === "footnoteSection") return false;
		if (isItem(node) || (parent === doc && !isList(node))) found.push(pos);
		return isItem(node) || isList(node);
	});
	return found;
}

/** `hit`에 맞는 블록. 겹쳐 있으면 가장 안쪽 항목이다. */
export function findBlock(view: EditorView, hit: (element: HTMLElement) => boolean): number | null {
	const inside = blockPositions(view.state.doc).filter((pos) => {
		const element = view.nodeDOM(pos);
		return element instanceof HTMLElement && hit(element);
	});
	return inside.at(-1) ?? null;
}

/** 커서가 있는 블록. 각주에 있으면 없다. */
export function caretBlock({ doc, selection }: EditorState): number | null {
	const { from } = selection;
	const at = selection instanceof NodeSelection ? from + 1 : from;
	const around = blockPositions(doc).filter((pos) => pos < at && at < pos + (doc.nodeAt(pos)?.nodeSize ?? 0) + 1);
	return around.at(-1) ?? null;
}

/** 블록이 화면에서 차지하는 자리. 목록 항목의 왼쪽 끝은 목록의 왼쪽 끝이라, 그 왼쪽에 선 것이 글머리 기호를 가리지 않는다. */
export function blockBox(view: EditorView, pos: number): Required<Spot> {
	const element = view.nodeDOM(pos);
	if (!(element instanceof HTMLElement)) return { left: 0, top: 0, width: 0, height: 0 };
	const { top, height } = element.getBoundingClientRect();
	const across = element.matches("li") ? (element.closest("ul, ol") ?? element) : element;
	const { left, width } = across.getBoundingClientRect();
	return { left, top, width, height };
}

/** 손잡이가 맞춰 설 자리. 글줄 블록은 첫 줄, 표는 첫 행의 가운데다. */
export function handleSpot(view: EditorView, pos: number): Spot {
	// 본문 뿌리의 줄 높이(`editor.css`의 `--monti-text-prose-line`). 두 줄 넘게 높은 상자는 첫 줄에 맞춘다. 모르면 자르지 않는다.
	const line = Number.parseFloat(getComputedStyle(view.dom).lineHeight) || Number.POSITIVE_INFINITY;
	const toFirstLine = (spot: Required<Spot>): Required<Spot> => ({
		...spot,
		height: spot.height < line * 2 ? spot.height : line,
	});
	const box = blockBox(view, pos);
	const element = view.nodeDOM(pos);
	const table =
		element instanceof HTMLTableElement
			? element
			: element instanceof HTMLElement && view.state.doc.nodeAt(pos)?.type.name === "table"
				? element.querySelector("table")
				: null;
	if (table) {
		const firstRow = table.rows[0];
		const row = !firstRow || table.rows.length <= 1 ? box.height : firstRow.getBoundingClientRect().bottom - box.top;
		return toFirstLine({ ...box, left: box.left - TABLE_LANE, height: row });
	}
	if (element instanceof HTMLElement && view.state.doc.nodeAt(pos)?.type.name === "heading") {
		return toFirstLine({ ...box, height: Number.parseFloat(getComputedStyle(element).lineHeight) || box.height });
	}
	return toFirstLine(box);
}
