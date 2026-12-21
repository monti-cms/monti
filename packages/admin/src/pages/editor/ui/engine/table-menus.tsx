import { Anchored, Icon, Menu, MenuItem, MenuSeparator, TableGrip } from "@monti-cms/ui";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2 } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { TableEdit } from "./table-commands.ts";

interface GripProps {
	element: HTMLTableElement;
	/** 하나만 남았으면 지우기를 두지 않는다. */
	only: boolean;
	onEdit: (edit: TableEdit) => void;
}

export function ColumnGrip({ element, column, only, onEdit }: GripProps & { column: number }) {
	const m = useMessages().editor.table;
	const cell = element.rows[0]?.cells[column] ?? null;
	const wrapRect = (element.closest(".ma-table-wrap") ?? element).getBoundingClientRect();
	const cellRect = cell?.getBoundingClientRect();
	if (cellRect) {
		const mid = cellRect.left + cellRect.width / 2;
		if (mid < wrapRect.left || mid > wrapRect.right) return null;
	}
	// 손잡이는 감싼 칸의 바깥 테두리 위에 선다. 바깥 줄은 첫 줄 칸이 아니라 감싼 칸이 그린다.
	const anchor = cell
		? {
				context: element,
				spot: () => {
					const visible = (element.closest(".ma-table-wrap") ?? element).getBoundingClientRect();
					const { left, width } = cell.getBoundingClientRect();
					return { left, top: visible.top, width, height: visible.height };
				},
			}
		: null;
	return (
		<Anchored anchor={anchor} place="table-above">
			<TableGrip
				along="column"
				label={m.columnMenu(column + 1)}
				trigger={(grip) => (
					<Menu trigger={grip} align="center">
						<MenuItem onClick={() => onEdit({ kind: "addColumn", at: column })}>
							<Icon icon={ArrowLeft} />
							{m.columnLeft}
						</MenuItem>
						<MenuItem onClick={() => onEdit({ kind: "addColumn", at: column + 1 })}>
							<Icon icon={ArrowRight} />
							{m.columnRight}
						</MenuItem>
						{only ? null : (
							<>
								<MenuSeparator />
								<MenuItem danger onClick={() => onEdit({ kind: "removeColumn", at: column })}>
									<Icon icon={Trash2} />
									{m.removeColumn}
								</MenuItem>
							</>
						)}
					</Menu>
				)}
			/>
		</Anchored>
	);
}

export function RowGrip({ element, row, only, onEdit }: GripProps & { row: number }) {
	const m = useMessages().editor.table;
	const cell = element.rows[row]?.cells[0] ?? null;
	const anchor = cell
		? {
				context: element,
				spot: () => {
					const visible = (element.closest(".ma-table-wrap") ?? element).getBoundingClientRect();
					const { top, height } = cell.getBoundingClientRect();
					return { left: visible.left, top, width: visible.width, height };
				},
			}
		: null;
	return (
		<Anchored anchor={anchor} place="table-left">
			<TableGrip
				along="row"
				label={m.rowMenu(row + 1)}
				trigger={(grip) => (
					<Menu trigger={grip}>
						<MenuItem onClick={() => onEdit({ kind: "addRow", at: row })}>
							<Icon icon={ArrowUp} />
							{m.rowAbove}
						</MenuItem>
						<MenuItem onClick={() => onEdit({ kind: "addRow", at: row + 1 })}>
							<Icon icon={ArrowDown} />
							{m.rowBelow}
						</MenuItem>
						{only ? null : (
							<>
								<MenuSeparator />
								<MenuItem danger onClick={() => onEdit({ kind: "removeRow", at: row })}>
									<Icon icon={Trash2} />
									{m.removeRow}
								</MenuItem>
							</>
						)}
					</Menu>
				)}
			/>
		</Anchored>
	);
}
