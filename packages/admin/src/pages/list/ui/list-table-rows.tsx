import { Checkbox, ContextMenu, ItemLink, LocaleBadge, StatusDot, TableCell, TableRow } from "@monti-cms/ui";
import { memo } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryPath } from "../../../entities/entry/model/entry.ts";
import {
	ParentFolderRow,
	type ParentFolderRowProps,
	SharedFolderTableRow,
	type SharedFolderTableRowProps,
} from "../../../entities/folder/ui/folder-table-rows.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import {
	handleSelectableLinkClick,
	handleSelectableRowClick,
	preventShiftTextSelect,
} from "../../../shared/ui/row-select.ts";
import { type ColumnDef, columnAlign } from "../model/columns.ts";
import { summarizeValues } from "../model/rows.ts";
import {
	type EntryItemProps,
	folderPath,
	useEntryItemDrag,
	useFolderDragAndDrop,
	useFolderDroppable,
} from "./list-dnd.tsx";
import { EntryMenuItems, EntryMoreMenu, usePublicationMenu } from "./list-menus.tsx";

function formatFieldValue(
	entry: Entry,
	column: ColumnDef,
	relationLookup: Record<string, ReadonlyMap<string, string>>,
	yesLabel: string,
	noLabel: string,
	formatDate: (date: Date) => string,
): string {
	const raw = entry.fields[column.key];
	if (raw === null || raw === undefined || raw === "") return "—";
	if (column.fieldType === "relation") {
		const map = column.to ? relationLookup[column.to] : undefined;
		const ids = Array.isArray(raw) ? raw.map(String) : [String(raw)];
		return summarizeValues(ids.map((id) => map?.get(id) ?? id)) || "—";
	}
	if (column.fieldType === "select") {
		return summarizeValues(Array.isArray(raw) ? raw.map(String) : [String(raw)]) || "—";
	}
	if (column.fieldType === "boolean") return raw === true ? yesLabel : noLabel;
	if (column.fieldType === "date") {
		const parsed = raw instanceof Date ? raw : new Date(String(raw));
		return Number.isNaN(parsed.getTime()) ? String(raw) : formatDate(parsed);
	}
	return String(raw);
}

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(공용 `ParentFolderRow` + `@dnd-kit/core` 드롭 대상). */
export function ParentFolderTableRow({
	collection,
	...row
}: Omit<ParentFolderRowProps, "href" | "rowRef" | "dropTarget"> & { collection: string }) {
	const hrefOf = useHrefOf();
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", row.parentFolderId);
	return (
		<ParentFolderRow
			{...row}
			href={hrefOf(folderPath(collection, row.parentFolderId))}
			rowRef={setNodeRef}
			dropTarget={isOver}
		/>
	);
}

/** 표 상단의 직속 하위 폴더 한 줄(공용 `SharedFolderTableRow` + `@dnd-kit/core` 드래그·드롭). */
export const FolderTableRow = memo(function FolderTableRow({
	collection,
	...row
}: Omit<SharedFolderTableRowProps, "href" | "rowRef" | "dropTarget" | "dragging" | "rowListeners"> & {
	collection: string;
}) {
	const { folder } = row;
	const hrefOf = useHrefOf();
	const { setNodeRef, listeners, isOver, isDragging } = useFolderDragAndDrop(folder);
	return (
		<SharedFolderTableRow
			{...row}
			href={hrefOf(folderPath(collection, folder.id))}
			rowRef={setNodeRef}
			dropTarget={isOver}
			dragging={isDragging}
			rowListeners={listeners}
		/>
	);
});

/** 표의 글 한 줄(행 전체 클릭 열기 · 체크박스 · 스키마 기반 열 · 미번역 라벨 · 우클릭/`…` 메뉴 · `@dnd-kit/core` 드래그 이동). */
export const EntryTableRow = memo(function EntryTableRow({
	entry,
	schema,
	visibleColumns,
	selectedLocale,
	selected,
	relationLookup,
	outdated,
	actions,
	onToggleSelect,
}: EntryItemProps & {
	visibleColumns: readonly ColumnDef[];
	relationLookup: Record<string, ReadonlyMap<string, string>>;
}) {
	const m = useMessages();
	const hrefOf = useHrefOf();
	const { rawTitle, displayTitle, status, statusLabel, isFallback, sourceLocale, listeners, setNodeRef, isDragging } =
		useEntryItemDrag({ entry, schema, selectedLocale });
	const toggle = (checked: boolean, shiftKey: boolean) => onToggleSelect(entry.id, checked, shiftKey);
	const reviewed = usePublicationMenu(entry, status);

	return (
		<ContextMenu
			onOpenChange={reviewed.onOpenChange}
			trigger={
				<TableRow
					ref={setNodeRef}
					interactive
					selected={selected}
					dragging={isDragging}
					onMouseDown={preventShiftTextSelect}
					onClick={(event) => handleSelectableRowClick(event, selected, toggle, () => actions.onOpenEntry(entry))}
					{...listeners}
				>
					<TableCell
						compact
						onClick={(event) => event.stopPropagation()}
						onPointerDown={(event) => event.stopPropagation()}
					>
						<Checkbox
							checked={selected}
							aria-label={m.list.select(displayTitle)}
							onToggle={(checked, { shiftKey }) => toggle(checked, shiftKey)}
						/>
					</TableCell>
					{visibleColumns.map((col) => {
						if (col.kind === "status") {
							return (
								<TableCell key={col.key}>
									<StatusDot status={status} label={statusLabel} note={outdated ? m.list.outdated : undefined} />
								</TableCell>
							);
						}
						if (col.kind === "title") {
							const isUntitled = rawTitle.length === 0;
							return (
								<TableCell key={col.key} grow>
									<span className="flex min-w-0 items-center gap-2">
										<ItemLink
											tone={isUntitled || isFallback ? "soft" : "strong"}
											href={hrefOf(entryPath(entry))}
											draggable={false}
											title={displayTitle}
											onClick={(event) =>
												handleSelectableLinkClick(event, selected, toggle, () => actions.onOpenEntry(entry))
											}
										>
											{displayTitle}
										</ItemLink>
										{isFallback ? <LocaleBadge code={sourceLocale} /> : null}
									</span>
								</TableCell>
							);
						}
						if (col.kind === "slug") {
							return (
								<TableCell key={col.key}>
									<span className="font-mono text-ink-soft text-type-caption">{entry.slug ?? "—"}</span>
								</TableCell>
							);
						}
						if (col.kind === "created" || col.kind === "updated") {
							const stamp = col.kind === "created" ? entry.created_at : entry.updated_at;
							return (
								<TableCell key={col.key} align="end">
									<span className="text-ink-soft tabular-nums">{m.format.date(stamp)}</span>
								</TableCell>
							);
						}
						const text = formatFieldValue(
							entry,
							col,
							relationLookup,
							m.list.booleanYes,
							m.list.booleanNo,
							m.format.date,
						);
						const align = columnAlign(col);
						return (
							<TableCell key={col.key} align={align}>
								<span className={align === "end" ? "truncate text-ink-soft tabular-nums" : "truncate text-ink-soft"}>
									{text}
								</span>
							</TableCell>
						);
					})}
					<TableCell
						compact
						align="end"
						onClick={(event) => event.stopPropagation()}
						onPointerDown={(event) => event.stopPropagation()}
					>
						<EntryMoreMenu displayTitle={displayTitle} entry={entry} status={status} actions={actions} />
					</TableCell>
				</TableRow>
			}
		>
			<RowContextMenu
				selected={selected}
				single={
					<EntryMenuItems
						entry={entry}
						review={reviewed.review}
						status={reviewed.status}
						kind="context"
						actions={actions}
					/>
				}
			/>
		</ContextMenu>
	);
});
