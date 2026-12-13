import { Checkbox, ContextMenu, Icon, StatusDot, TableCell, TableRow } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { summarizeValues } from "../model/rows.ts";
import { folderHref, useEntryItemDrag, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";
import {
	type EntryMenuActions,
	EntryMenuItems,
	EntryMoreMenu,
	type FolderMenuActions,
	FolderMenuItems,
	FolderMoreMenu,
} from "./list-menus.tsx";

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

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(행 전체 클릭 이동 + `@dnd-kit/core` 드롭 대상). */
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
	const m = useMessages();
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	const href = folderHref(collection, parentFolderId);

	return (
		<TableRow ref={setNodeRef} interactive dropTarget={isOver} onClick={() => onOpenFolder(parentFolderId)}>
			<TableCell compact />
			{visibleColumns.map((col, idx) => (
				<TableCell key={col.key} grow={col.kind === "title"}>
					{idx === titleColIndex ? (
						<a
							href={href}
							draggable={false}
							onClick={(event) => {
								event.preventDefault();
								event.stopPropagation();
								onOpenFolder(parentFolderId);
							}}
							className="inline-flex min-h-6 min-w-6 max-w-full items-center gap-2 rounded-sm font-medium text-muted no-underline outline-none hover:text-ink focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
						>
							<Icon icon={FolderUp} size="sm" />
							<span className="truncate">{m.list.parentFolder}</span>
						</a>
					) : null}
				</TableCell>
			))}
			<TableCell compact align="end" />
		</TableRow>
	);
}

/** 표 상단의 직속 하위 폴더 한 줄(행 전체 클릭 진입 · 체크박스 없이 제목 열 시작선 정렬 · `@dnd-kit/core` 드롭 대상). */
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
		<ContextMenu
			trigger={
				<TableRow
					ref={setNodeRef}
					interactive
					dropTarget={isOver}
					dragging={isDragging}
					onClick={() => {
						if (!suppressClick()) actions.onOpenFolder(folder.id);
					}}
					{...listeners}
				>
					<TableCell compact />
					{visibleColumns.map((col, idx) => (
						<TableCell key={col.key} grow={col.kind === "title"}>
							{idx === titleColIndex ? (
								<a
									href={folderHref(collection, folder.id)}
									draggable={false}
									onClick={(event) => {
										event.preventDefault();
										event.stopPropagation();
										if (!suppressClick()) actions.onOpenFolder(folder.id);
									}}
									className="inline-flex min-h-6 min-w-6 max-w-full items-center gap-2.5 rounded-sm font-semibold text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
								>
									<span className="inline-flex h-5.5 w-6.5 shrink-0 items-center justify-center rounded-sm bg-fill text-label">
										<Icon icon={FolderIcon} size="sm" />
									</span>
									<span className="truncate" title={folder.name}>
										{folder.name}
									</span>
								</a>
							) : null}
						</TableCell>
					))}
					<TableCell
						compact
						align="end"
						onClick={(event) => event.stopPropagation()}
						onPointerDown={(event) => event.stopPropagation()}
					>
						<FolderMoreMenu folder={folder} actions={actions} />
					</TableCell>
				</TableRow>
			}
		>
			<FolderMenuItems folder={folder} kind="context" actions={actions} />
		</ContextMenu>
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
													? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-normal text-muted no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
													: isFallback
														? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-normal text-label no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
														: "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-semibold text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
											}
										>
											<span className="truncate" title={displayTitle}>
												{displayTitle}
											</span>
										</a>
										{isFallback ? (
											<span className="shrink-0 rounded-xs bg-fill px-1.5 py-0.5 font-mono text-muted text-type-caption">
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
									<span className="font-mono text-muted text-type-caption">{entry.slug ?? "—"}</span>
								</TableCell>
							);
						}
						if (col.kind === "updated") {
							return (
								<TableCell key={col.key} align="end">
									<span className="text-muted tabular-nums">{m.format.date(entry.updated_at)}</span>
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
						return (
							<TableCell key={col.key}>
								<span className="truncate text-label">{text}</span>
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
