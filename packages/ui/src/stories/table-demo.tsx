// 표 스토리의 움직이는 예시. 부품 코드는 이 파일을 가져오지 않는다.

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { Icon, Menu, MenuItem, MenuSeparator, ScrollArea } from "../foundation.ts";
import { Anchored } from "../patterns/anchored.tsx";
import { TableAddStrip, TableColumnResize, TableGrip } from "../patterns/table-grips.tsx";
import { newId, Paper } from "./editor-demo.tsx";

const COLUMNS = ["구간", "거리", "걸리는 시간"];
const ROWS = [
	{ id: "head", cells: { 구간: "구간", 거리: "거리", "걸리는 시간": "걸리는 시간" } },
	{ id: "first", cells: { 구간: "역에서 둑길까지", 거리: "1.2km", "걸리는 시간": "20분" } },
] satisfies DemoRow[];

/** 열이 줄어드는 끝(px). */
const MIN_COLUMN = 64;

interface DemoRow {
	id: string;
	/** 열 이름마다 칸의 글. 새 열은 비어 있다. */
	cells: Record<string, string>;
}

/** 열마다의 몫(`widths`)으로 표 너비를 나눈다. 경계를 끌면 양옆 두 열만 몫을 주고받아 표 너비는 그대로다. */
function useColumnWidths(columns: string[], table: HTMLTableElement | null) {
	const [widths, setWidths] = useState<Record<string, number>>({});
	const share = (column: string | undefined) => (column === undefined ? 0 : (widths[column] ?? 1));
	const total = columns.reduce((sum, column) => sum + share(column), 0);
	const tableWidth = table?.clientWidth ?? 0;
	const px = (column: string | undefined) => (share(column) / total) * tableWidth;
	return {
		percent: (column: string) => `${(share(column) / total) * 100}%`,
		borders: columns.slice(0, -1).map((column, index) => {
			const next = columns[index + 1] ?? column;
			const pair = px(column) + px(next);
			return {
				column,
				value: px(column),
				min: MIN_COLUMN,
				max: pair - MIN_COLUMN,
				/** 표 왼쪽 끝에서 이 열의 오른쪽 경계까지. */
				end: columns.slice(0, index + 1).reduce((sum, each) => sum + px(each), 0),
				onChange: (to: number) => {
					const both = share(column) + share(next);
					setWidths((was) => ({ ...was, [column]: (to / pair) * both, [next]: both - (to / pair) * both }));
				},
			};
		}),
	};
}

export function TableDemo() {
	const [columns, setColumns] = useState(COLUMNS);
	const [rows, setRows] = useState<DemoRow[]>(ROWS);
	const [cell, setCell] = useState({ row: 1, column: 1 });
	const [table, setTable] = useState<HTMLTableElement | null>(null);
	const { percent, borders } = useColumnWidths(columns, table);
	const addRow = (at: number) => setRows((was) => was.toSpliced(at, 0, { id: newId(), cells: {} }));
	const addColumn = (at: number) => setColumns((was) => was.toSpliced(at, 0, newId()));
	const removeRow = () => {
		setRows((was) => was.toSpliced(cell.row, 1));
		setCell({ ...cell, row: Math.max(0, cell.row - 1) });
	};
	const removeColumn = () => {
		setColumns((was) => was.toSpliced(cell.column, 1));
		setCell({ ...cell, column: Math.max(0, cell.column - 1) });
	};
	const edge = (along: "column" | "row") => () => {
		const { left, right, top, bottom, width, height } = table?.getBoundingClientRect() ?? new DOMRect();
		return along === "column"
			? { left: right + 4, top, width: 16, height }
			: { left, top: bottom + 4, width, height: 16 };
	};
	const border = (end: number) => () => {
		const { left, top, height } = table?.getBoundingClientRect() ?? new DOMRect();
		return { left: left + end - 12, top, width: 24, height };
	};
	return (
		<Paper label="칸을 누르면 그 열과 행에 손잡이가 서고, 열 사이 선을 끌면 너비가 바뀌어요">
			<div className="flex h-72 flex-col">
				<ScrollArea>
					<div className="px-5 pt-5">
						<table ref={setTable} className="w-full table-fixed border-collapse text-type-body">
							<colgroup>
								{columns.map((column) => (
									<col key={column} style={{ width: percent(column) }} />
								))}
							</colgroup>
							<tbody>
								{rows.map((row, r) => (
									<tr key={row.id}>
										{columns.map((column, c) => (
											<td
												key={column}
												onPointerDown={() => setCell({ row: r, column: c })}
												className={`h-10 border border-line px-3 ${r === 0 ? "bg-fill font-semibold" : ""} ${r === cell.row && c === cell.column ? "outline-2 outline-primary -outline-offset-2" : ""}`}
											>
												{row.cells[column]}
											</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
						<div className="h-72 pt-10 text-ink-soft text-type-control">
							아래로 스크롤하면 손잡이가 종이 밖으로 새지 않아요.
						</div>
					</div>
					<Anchored anchor={table?.rows[0]?.cells[cell.column] ?? null} place="table-above">
						<TableGrip
							along="column"
							label={`${cell.column + 1}열 메뉴`}
							trigger={(grip) => (
								<Menu trigger={grip} align="center">
									<MenuItem onClick={() => addColumn(cell.column)}>
										<Icon icon={ArrowLeft} />
										왼쪽에 열 추가
									</MenuItem>
									<MenuItem onClick={() => addColumn(cell.column + 1)}>
										<Icon icon={ArrowRight} />
										오른쪽에 열 추가
									</MenuItem>
									<MenuSeparator />
									<MenuItem danger disabled={columns.length === 1} onClick={removeColumn}>
										<Icon icon={Trash2} />열 지우기
									</MenuItem>
								</Menu>
							)}
						/>
					</Anchored>
					<Anchored anchor={table?.rows[cell.row]?.cells[0] ?? null} place="table-left">
						<TableGrip
							along="row"
							label={`${cell.row + 1}행 메뉴`}
							trigger={(grip) => (
								<Menu trigger={grip}>
									<MenuItem onClick={() => addRow(cell.row)}>
										<Icon icon={ArrowUp} />
										위에 행 추가
									</MenuItem>
									<MenuItem onClick={() => addRow(cell.row + 1)}>
										<Icon icon={ArrowDown} />
										아래에 행 추가
									</MenuItem>
									<MenuSeparator />
									<MenuItem danger disabled={rows.length === 1} onClick={removeRow}>
										<Icon icon={Trash2} />행 지우기
									</MenuItem>
								</Menu>
							)}
						/>
					</Anchored>
					{borders.map(({ column, end, ...size }, index) => (
						<Anchored key={column} anchor={table && { spot: border(end), context: table }} place="over-box">
							<TableColumnResize label={`${index + 1}열 너비`} {...size} />
						</Anchored>
					))}
					<Anchored anchor={table && { spot: edge("column"), context: table }} place="over-box">
						<TableAddStrip along="column" label="열 추가" onClick={() => addColumn(columns.length)} />
					</Anchored>
					<Anchored anchor={table && { spot: edge("row"), context: table }} place="over-box">
						<TableAddStrip along="row" label="행 추가" onClick={() => addRow(rows.length)} />
					</Anchored>
				</ScrollArea>
			</div>
		</Paper>
	);
}
