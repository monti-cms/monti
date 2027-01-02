import { Anchored, TableAddStrip, TableColumnResize } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import { type Editor, useEditorState } from "@tiptap/react";
import { useEffect, useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { columnShares, moveBorder, savedShares } from "../../model/table-columns.ts";
import { editBody } from "./body-host.tsx";
import { type CellSpot, caretCell, columnCount, editTable, type TableEdit, type TableSpot } from "./table-commands.ts";
import { ColumnGrip, RowGrip } from "./table-menus.tsx";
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
	const dom = editor.view.nodeDOM(pos);
	const element =
		dom instanceof HTMLTableElement ? dom : dom instanceof HTMLElement ? dom.querySelector("table") : null;
	if (node?.type.name !== "table" || !(element instanceof HTMLTableElement)) return null;
	return { table: { pos, node }, element, caret: caret?.pos === pos ? caret : null };
}

/** 표가 가로 스크롤할 때 손잡이와 경계 자리를 다시 계산하게 한다. */
function useWrapScroll(element: HTMLTableElement | null): number {
	const [tick, setTick] = useState(0);
	useEffect(() => {
		const wrap = element?.closest(".ma-table-wrap");
		if (!wrap) return;
		const onScroll = () => setTick((count) => count + 1);
		wrap.addEventListener("scroll", onScroll, { passive: true });
		return () => wrap.removeEventListener("scroll", onScroll);
	}, [element]);
	return tick;
}

/** 열 사이 경계들. 끄는 동안은 표에 미리 보이기만 하고, 놓으면 저장한다. 가로 스크롤 영역 밖 경계는 숨긴다. */
function ColumnBorders({ editor, table, element }: { editor: Editor; table: TableSpot; element: HTMLTableElement }) {
	const m = useMessages();
	const width = useWidth(element);
	const [dragged, setDragged] = useState<number[] | null>(null);
	const columns = columnCount(table.node);
	const saved = savedShares(table.node.attrs.colWidths, columns);
	const shares = dragged?.length === columns ? dragged : columnShares(table.node.attrs.colWidths, columns);
	const px = (share: number) => (share / 100) * width;
	const endOf = (border: number) => shares.slice(0, border + 1).reduce((sum, share) => sum + share, 0);

	const cancelResize = () => {
		paintShares(element, saved);
		setDragged(null);
	};
	const resize = (border: number, to: number, done: boolean) => {
		const next = moveBorder(shares, border, (to / width) * 100);
		paintShares(element, next);
		setDragged(done ? null : next);
		if (!done) return;
		const before = columnShares(table.node.attrs.colWidths, columns);
		// 반올림 때문에 실제 열의 몫이 바뀌지 않으면 저장하지 않는다.
		if (Math.abs((before[border] ?? 0) - (next[border] ?? 0)) < 0.1) paintShares(element, saved);
		else editor.view.dispatch(closeHistory(editor.state.tr).setNodeAttribute(table.pos, "colWidths", next));
	};

	const wrap = element.closest(".ma-table-wrap");
	const wrapRect = (wrap ?? element).getBoundingClientRect();
	const tableLeft = element.getBoundingClientRect().left;

	const borders = shares
		.slice(0, -1)
		.map((share, border) => {
			const pair = px(share + (shares[border + 1] ?? 0));
			const min = Math.min(MIN_COLUMN, pair / 2);
			const x = tableLeft + px(endOf(border));
			const visible = x >= wrapRect.left + 4 && x <= wrapRect.right - 4;
			const spot = () => {
				const { left, top, height } = element.getBoundingClientRect();
				return { left: left + px(endOf(border)) - 12, top, width: 24, height };
			};
			return { border, visible, spot, size: { value: px(share), min, max: pair - min } };
		})
		.filter((item) => item.visible);
	return borders.map(({ border, spot, size }) => (
		<Anchored key={border} anchor={{ spot, context: element }} place="over-box">
			<TableColumnResize
				label={m.editor.table.columnWidth(border + 1)}
				{...size}
				onChange={(to, done) => resize(border, to, done)}
				onCancel={cancelResize}
			/>
		</Anchored>
	));
}

/** 본문 표의 도구: 열과 행 손잡이 · 더하기 띠 · 열 경계. 읽기 전용에서는 두지 않는다. */
export function TableTools({ editor }: { editor: Editor }) {
	const m = useMessages();
	const active = useActiveTable(editor);
	useWrapScroll(active?.element ?? null);
	if (!active) return null;
	const { table, element, caret } = active;
	const columns = columnCount(table.node);
	const rows = table.node.childCount;
	const edit = (change: TableEdit) => editBody(editor, (tr) => editTable(tr, table, change), { scroll: false });
	// 더하기 띠는 감싼 칸의 바깥 테두리에서 4px 떨어진다. 바깥 줄은 표가 아니라 감싼 칸이 그린다.
	const edge = (along: "column" | "row") => () => {
		const visible = (element.closest(".ma-table-wrap") ?? element).getBoundingClientRect();
		return along === "column"
			? { left: visible.right + 4, top: visible.top, width: 16, height: visible.height }
			: { left: visible.left, top: visible.bottom + 4, width: visible.width, height: 16 };
	};
	return (
		<>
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
