import { Checkbox, ContextMenu, StatusDot, TableCell, TableRow } from "@monti-cms/ui";
import type { Entry, Folder } from "../../../data/types.ts";
import { ParentFolderRow, SharedFolderTableRow } from "../../../entities/folder/ui/folder-table-rows.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ColumnDef, columnAlign } from "../model/columns.ts";
import { summarizeValues } from "../model/rows.ts";
import { folderHref, useEntryItemDrag, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";
import { type EntryMenuActions, EntryMenuItems, EntryMoreMenu, type FolderMenuActions } from "./list-menus.tsx";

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
	parentFolderId,
	visibleColumns,
	titleColIndex,
	onOpenFolder,
}: {
	collection: string;
	parentFolderId: string | null;
	visibleColumns: readonly ColumnDef[];
	titleColIndex: number;
	onOpenFolder: (folderId: string | null) => void;
}) {
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	return (
		<ParentFolderRow
			href={folderHref(collection, parentFolderId)}
			parentFolderId={parentFolderId}
			columns={visibleColumns.map((col) => ({ key: col.key, grow: col.kind === "title" }))}
			nameColIndex={titleColIndex}
			onOpenFolder={onOpenFolder}
			rowRef={setNodeRef}
			dropTarget={isOver}
		/>
	);
}

/** 표 상단의 직속 하위 폴더 한 줄(공용 `SharedFolderTableRow` + `@dnd-kit/core` 드래그·드롭). */
export function FolderTableRow({
	collection,
	folder,
	visibleColumns,
	titleColIndex,
	actions,
}: {
	collection: string;
	folder: Folder;
	visibleColumns: readonly ColumnDef[];
	titleColIndex: number;
	actions: FolderMenuActions;
}) {
	const { setNodeRef, listeners, isOver, isDragging, suppressClick } = useFolderDragAndDrop(folder);
	return (
		<SharedFolderTableRow
			folder={folder}
			href={folderHref(collection, folder.id)}
			columns={visibleColumns.map((col) => ({ key: col.key, grow: col.kind === "title" }))}
			nameColIndex={titleColIndex}
			actions={actions}
			rowRef={setNodeRef}
			dropTarget={isOver}
			dragging={isDragging}
			suppressClick={suppressClick}
			rowListeners={listeners}
		/>
	);
}

/** 표의 글 한 줄(행 전체 클릭 열기 · 체크박스 · 스키마 기반 열 · 미번역 라벨 · 우클릭/`…` 메뉴 · `@dnd-kit/core` 드래그 이동). */
export function EntryTableRow({
	collection,
	entry,
	visibleColumns,
	selectedLocale,
	selected,
	selectedIds,
	relationLookup,
	actions,
	onToggleSelect,
}: {
	collection: string;
	entry: Entry;
	visibleColumns: readonly ColumnDef[];
	selectedLocale: string;
	selected: boolean;
	selectedIds: ReadonlySet<string>;
	relationLookup: Record<string, ReadonlyMap<string, string>>;
	actions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean) => void;
}) {
	const m = useMessages();
	const { rawTitle, displayTitle, status, isFallback, sourceLocale, listeners, setNodeRef, isDragging, suppressClick } =
		useEntryItemDrag({ entry, selectedLocale, selected, selectedIds, untitled: m.list.untitled });

	return (
		<ContextMenu
			trigger={
				<TableRow
					ref={setNodeRef}
					interactive
					selected={selected}
					dragging={isDragging}
					onClick={() => {
						if (!suppressClick()) actions.onOpenEntry(entry);
					}}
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
							onCheckedChange={(checked) => onToggleSelect(entry.id, Boolean(checked))}
						/>
					</TableCell>
					{visibleColumns.map((col) => {
						if (col.kind === "status") {
							return (
								<TableCell key={col.key}>
									<StatusDot status={status} label={m.list.statusLabels[status]} />
								</TableCell>
							);
						}
						if (col.kind === "title") {
							const isUntitled = rawTitle.length === 0;
							return (
								<TableCell key={col.key} grow>
									<span className="flex min-w-0 items-center gap-2">
										<a
											href={`#/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}`}
											draggable={false}
											title={displayTitle}
											onClick={(event) => {
												event.preventDefault();
												event.stopPropagation();
												actions.onOpenEntry(entry);
											}}
											className={
												isUntitled
													? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-mark font-normal text-ink-soft no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
													: isFallback
														? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-mark font-normal text-ink-soft no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
														: "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-mark font-semibold text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
											}
										>
											<span className="truncate" title={displayTitle}>
												{displayTitle}
											</span>
										</a>
										{isFallback ? (
											<span className="shrink-0 rounded-mark bg-fill px-1.5 py-0.5 font-mono text-ink-soft text-type-caption">
												{sourceLocale.toUpperCase()}
											</span>
										) : null}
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
			<EntryMenuItems entry={entry} status={status} kind="context" actions={actions} />
		</ContextMenu>
	);
}
