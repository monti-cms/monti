import { Anchored, BlockHandle, Icon, Menu, MenuItem, MenuSeparator, TableGrip } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Heading, Trash2 } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { removeBlock } from "./block-edits.ts";
import type { TableEdit, TableSpot } from "./table-commands.ts";

/** 표 왼쪽에서 행 손잡이가 쓰는 너비(px). 블록 손잡이는 그 왼쪽에 선다. */
const TABLE_LANE = 22;

interface GripProps {
	element: HTMLTableElement;
	/** 하나만 남았으면 지우기를 두지 않는다. */
	only: boolean;
	onEdit: (edit: TableEdit) => void;
}

export function ColumnGrip({ element, column, only, onEdit }: GripProps & { column: number }) {
	const m = useMessages().editor.table;
	return (
		<Anchored anchor={element.rows[0]?.cells[column] ?? null} place="table-above">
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
	return (
		<Anchored anchor={element.rows[row]?.cells[0] ?? null} place="table-left">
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

/** 표의 블록 손잡이: 아래에 문단 더하기와 표 메뉴(머리글 행 · 표 지우기). */
export function TableHandle({
	editor,
	table: { pos, node },
	element,
}: {
	editor: Editor;
	table: TableSpot;
	element: HTMLTableElement;
}) {
	const m = useMessages().editor.table;
	const spot = () => {
		const { left, top, width } = element.getBoundingClientRect();
		return { left: left - TABLE_LANE, top, width, height: element.rows[0]?.getBoundingClientRect().height ?? 0 };
	};
	const header = node.attrs.header === true;
	const after = pos + node.nodeSize;
	return (
		<Anchored anchor={{ spot, context: element }} place="block-left">
			<BlockHandle
				addLabel={m.addBelow}
				gripLabel={m.blockMenu}
				onAdd={() =>
					editor
						.chain()
						.insertContentAt(after, { type: "paragraph" })
						.setTextSelection(after + 1)
						.focus()
						.run()
				}
				gripTrigger={(grip) => (
					<Menu trigger={grip}>
						<MenuItem
							role="menuitemcheckbox"
							aria-checked={header}
							trail={header ? <Icon icon={Check} /> : undefined}
							onClick={() =>
								editor.view.dispatch(
									closeHistory(editor.state.tr).setNodeAttribute(pos, "header", header ? null : true),
								)
							}
						>
							<Icon icon={Heading} />
							{m.headerRow}
						</MenuItem>
						<MenuSeparator />
						<MenuItem
							danger
							onClick={() =>
								editor
									.chain()
									.command(({ tr }) => {
										removeBlock(tr, pos);
										return true;
									})
									.focus(undefined, { scrollIntoView: false })
									.run()
							}
						>
							<Icon icon={Trash2} />
							{m.remove}
						</MenuItem>
					</Menu>
				)}
			/>
		</Anchored>
	);
}
