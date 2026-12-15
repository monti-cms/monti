import { Anchored, TableAddStrip, TableColumnResize } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import { type Editor, useEditorState } from "@tiptap/react";
import { useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { columnShares, moveBorder, savedShares } from "../../model/table-columns.ts";
import { type CellSpot, caretCell, columnCount, editTable, type TableEdit, type TableSpot } from "./table-commands.ts";
import { ColumnGrip, RowGrip, TableHandle } from "./table-menus.tsx";
import { paintShares } from "./table-nodes.ts";
import { useHoveredTable, useWidth } from "./use-table-box.ts";

/** 열이 줄어드는 끝(px). */
const MIN_COLUMN = 64;

interface ActiveTable {
	table: TableSpot;
	element: HTMLTableElement;
	/** 커서가 이 표 안에 있으면 그 칸. */
	caret: CellSpot | null;
}

/** 도구를 세울 표: 포인터가 가리키는 표, 없으면 커서가 있는 표. */
function useActiveTable(editor: Editor): ActiveTable | null {
	useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber });
	const hovered = useHoveredTable(editor);
	const caret = caretCell(editor.state);
	const pos = hovered ? editor.view.posAtDOM(hovered, 0) - 1 : caret?.pos;
	if (pos === undefined) return null;
	const node = editor.state.doc.nodeAt(pos);
	const element = editor.view.nodeDOM(pos);
	if (node?.type.name !== "table" || !(element instanceof HTMLTableElement)) return null;
	return { table: { pos, node }, element, caret: caret?.pos === pos ? caret : null };
}

/** 열 사이 경계들. 끄는 동안은 표에 미리 보이기만 하고, 놓으면 저장한다. */
function ColumnBorders({ editor, table, element }: { editor: Editor; table: TableSpot; element: HTMLTableElement }) {
	const m = useMessages();
	const width = useWidth(element);
	const [dragged, setDragged] = useState<number[] | null>(null);
	const columns = columnCount(table.node);
	const saved = savedShares(table.node.attrs.colWidths, columns);
	const shares = dragged?.length === columns ? dragged : columnShares(table.node.attrs.colWidths, columns);
	const px = (share: number) => (share / 100) * width;
	const endOf = (border: number) => shares.slice(0, border + 1).reduce((sum, share) => sum + share, 0);

	const resize = (border: number, to: number, done: boolean) => {
		const next = moveBorder(shares, border, (to / width) * 100);
		paintShares(element, next);
		setDragged(done ? null : next);
		if (!done) return;
		const before = columnShares(table.node.attrs.colWidths, columns);
		// 끌다가 그만두면 처음 폭이 온다. 저장한 적 없는 표에 폭을 적지 않는다.
		if (Math.abs((before[border] ?? 0) - (next[border] ?? 0)) < 0.1) paintShares(element, saved);
		else editor.view.dispatch(closeHistory(editor.state.tr).setNodeAttribute(table.pos, "colWidths", next));
	};

	const borders = shares.slice(0, -1).map((share, border) => {
		const pair = px(share + (shares[border + 1] ?? 0));
		const min = Math.min(MIN_COLUMN, pair / 2);
		const spot = () => {
			const { left, top, height } = element.getBoundingClientRect();
			return { left: left + px(endOf(border)) - 12, top, width: 24, height };
		};
		return { border, spot, size: { value: px(share), min, max: pair - min } };
	});
	return borders.map(({ border, spot, size }) => (
		<Anchored key={border} anchor={{ spot, context: element }} place="over-box">
			<TableColumnResize
				label={m.editor.table.columnWidth(border + 1)}
				{...size}
				onChange={(to, done) => resize(border, to, done)}
			/>
		</Anchored>
	));
}

/** 본문 표의 도구: 블록 손잡이 · 열과 행 손잡이 · 더하기 띠 · 열 경계. 읽기 전용에서는 두지 않는다. */
export function TableTools({ editor }: { editor: Editor }) {
	const m = useMessages();
	const active = useActiveTable(editor);
	if (!active) return null;
	const { table, element, caret } = active;
	const columns = columnCount(table.node);
	const rows = table.node.childCount;
	const edit = (change: TableEdit) =>
		editor
			.chain()
			.command(({ tr }) => {
				editTable(tr, table, change);
				return true;
			})
			.focus(undefined, { scrollIntoView: false })
			.run();
	const edge = (along: "column" | "row") => () => {
		const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
		return along === "column"
			? { left: right + 4, top, width: 16, height }
			: { left, top: bottom + 4, width, height: 16 };
	};
	return (
		<>
			<TableHandle editor={editor} table={table} element={element} />
			{caret ? (
				<>
					<ColumnGrip element={element} column={caret.column} only={columns === 1} onEdit={edit} />
					<RowGrip element={element} row={caret.row} only={rows === 1} onEdit={edit} />
				</>
			) : null}
			<ColumnBorders editor={editor} table={table} element={element} />
			<Anchored anchor={{ spot: edge("column"), context: element }} place="over-box">
				<TableAddStrip
					along="column"
					label={m.editor.table.addColumn}
					onClick={() => edit({ kind: "addColumn", at: columns })}
				/>
			</Anchored>
			<Anchored anchor={{ spot: edge("row"), context: element }} place="over-box">
				<TableAddStrip along="row" label={m.editor.table.addRow} onClick={() => edit({ kind: "addRow", at: rows })} />
			</Anchored>
		</>
	);
}
