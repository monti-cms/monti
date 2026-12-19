import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { tableEditing } from "@tiptap/pm/tables";
import type { NodeView, ViewMutationRecord } from "@tiptap/pm/view";
import { mergeAttributes, Node } from "@tiptap/react";
import { savedShares } from "../../model/table-columns.ts";
import { parseJsonAttr } from "./block-id.ts";
import { cellKeys } from "./cell-keys.ts";
import { columnCount } from "./table-commands.ts";

/** 표에 열 폭을 그린다. 폭이 없으면 모든 열이 똑같이 나눈다. 폭을 끄는 동안 저장하지 않고 미리 보일 때도 쓴다. */
export function paintShares(table: HTMLTableElement, shares: readonly number[] | null): void {
	const group = table.querySelector("colgroup");
	group?.replaceChildren(
		...(shares ?? []).map((share) => {
			const column = document.createElement("col");
			column.style.width = `${share}%`;
			return column;
		}),
	);
}

/** 편집 화면의 표. 속성이 바뀌어도 요소를 새로 만들지 않아, 표를 가리키는 손잡이들이 그대로 붙어 있다. */
class TableView implements NodeView {
	dom: HTMLDivElement;
	table: HTMLTableElement;
	contentDOM: HTMLElement;

	constructor(private node: ProseMirrorNode) {
		this.dom = document.createElement("div");
		this.dom.className = "ma-table-wrap";
		this.table = document.createElement("table");
		this.contentDOM = document.createElement("tbody");
		this.table.append(document.createElement("colgroup"), this.contentDOM);
		this.dom.append(this.table);
		this.paint();
	}

	private paint() {
		const { header, colWidths, blockId } = this.node.attrs;
		const cols = columnCount(this.node);
		if (blockId) this.dom.setAttribute("data-block-id", String(blockId));
		else this.dom.removeAttribute("data-block-id");
		this.table.toggleAttribute("data-header", header === true);
		this.table.style.setProperty("--ma-table-cols", String(cols));
		paintShares(this.table, savedShares(colWidths, cols));
	}

	update(node: ProseMirrorNode) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.paint();
		return true;
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return mutation.type !== "selection" && !this.contentDOM.contains(mutation.target);
	}
}

/** 표. 머리글 행과 열 폭은 표의 속성이고, 칸은 글줄만 담는다. */
export const MontiTable = Node.create({
	name: "table",
	group: "block",
	content: "tableRow+",
	isolating: true,
	selectable: false,
	addAttributes() {
		return {
			header: {
				default: null,
				parseHTML: (element) =>
					element.hasAttribute("data-header")
						? parseJsonAttr(element.getAttribute("data-header"))
						: element.querySelector("tr:first-child > th") !== null || null,
				renderHTML: ({ header }) => ({ "data-header": JSON.stringify(header) }),
			},
			colWidths: {
				default: null,
				parseHTML: (element) => parseJsonAttr(element.getAttribute("data-col-widths")),
				renderHTML: ({ colWidths }) => (colWidths ? { "data-col-widths": JSON.stringify(colWidths) } : {}),
			},
		};
	},
	// prosemirror-tables는 노드의 `tableRole`로 표 · 행 · 칸을 알아본다.
	extendNodeSchema(extension) {
		const roles: Record<string, string> = { table: "table", tableRow: "row", tableCell: "cell" };
		return { tableRole: roles[extension.name] };
	},
	parseHTML() {
		return [{ tag: "table" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["table", mergeAttributes(HTMLAttributes), ["tbody", 0]];
	},
	addNodeView() {
		return ({ node }) => new TableView(node);
	},
	addProseMirrorPlugins() {
		return [tableEditing()];
	},
});

export const MontiTableRow = Node.create({
	name: "tableRow",
	content: "tableCell+",
	selectable: false,
	parseHTML() {
		return [{ tag: "tr" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["tr", HTMLAttributes, 0];
	},
});

/** `prosemirror-tables`가 읽는 칸 크기. 여러 칸을 합친 표는 저장할 수 없으므로 붙여넣어도 늘 한 칸이다. */
const single = (value: number | null) => ({ default: value, rendered: false, parseHTML: () => value });

export const MontiTableCell = Node.create({
	name: "tableCell",
	content: "inline*",
	isolating: true,
	selectable: false,
	priority: 200,
	addAttributes() {
		return { colspan: single(1), rowspan: single(1), colwidth: single(null) };
	},
	parseHTML() {
		return [{ tag: "td" }, { tag: "th" }];
	},
	renderHTML({ HTMLAttributes }) {
		return ["td", HTMLAttributes, 0];
	},
	addKeyboardShortcuts() {
		return cellKeys("tableCell");
	},
});
