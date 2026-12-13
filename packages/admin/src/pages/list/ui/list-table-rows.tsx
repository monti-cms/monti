import { Button, Checkbox, ContextMenu, Icon, Menu, StatusDot, TableCell, TableRow } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp, MoreHorizontal } from "lucide-react";
import { type DragEvent, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { resolveRowStatus, summarizeValues } from "../model/rows.ts";
import { type EntryMenuActions, EntryMenuItems, type FolderMenuActions, FolderMenuItems } from "./list-menus.tsx";

const ENTRY_DRAG_MIME = "application/x-monti-entry-ids";

export function readDraggedEntryIds(event: DragEvent, fallbackIds: readonly string[]): string[] {
	const raw = event.dataTransfer?.getData(ENTRY_DRAG_MIME);
	if (raw) {
		try {
			const parsed: unknown = JSON.parse(raw);
			if (Array.isArray(parsed)) return parsed.map(String).filter((id) => id.length > 0);
		} catch {
			// Fallback below
		}
	}
	return [...fallbackIds];
}

export function writeDraggedEntryIds(event: DragEvent, ids: readonly string[]) {
	if (!event.dataTransfer) return;
	event.dataTransfer.effectAllowed = "move";
	event.dataTransfer.setData(ENTRY_DRAG_MIME, JSON.stringify(ids));
	event.dataTransfer.setData("text/plain", ids.join(","));
}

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

function useFolderDropHandlers(
	draggingIds: readonly string[],
	targetFolderId: string | null,
	onDropEntries: (entryIds: string[], folderId: string | null) => void,
) {
	const [dragOver, setDragOver] = useState(false);
	return {
		dragOver,
		onDragOver: (event: DragEvent) => {
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
			setDragOver(true);
		},
		onDragLeave: () => setDragOver(false),
		onDrop: (event: DragEvent) => {
			event.preventDefault();
			setDragOver(false);
			const ids = readDraggedEntryIds(event, draggingIds);
			if (ids.length > 0) onDropEntries(ids, targetFolderId);
		},
	};
}

/** 하위 폴더 진입 시 표 최상단에 서는 상위 폴더 이동 행(드래그한 글을 놓아 상위 폴더로 옮길 수 있다). */
export function ParentFolderTableRow({
	collection,
	parentFolderId,
	visibleColumns,
	titleColIndex,
	draggingIds,
	onOpenFolder,
	onDropEntries,
}: {
	collection: string;
	parentFolderId: string | null;
	visibleColumns: readonly ColumnDef[];
	titleColIndex: number;
	draggingIds: readonly string[];
	onOpenFolder: (folderId: string | null) => void;
	onDropEntries: (entryIds: string[], folderId: string | null) => void;
}) {
	const m = useMessages();
	const { dragOver, ...dropProps } = useFolderDropHandlers(draggingIds, parentFolderId, onDropEntries);
	const href = parentFolderId
		? `#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(parentFolderId)}`
		: `#/c/${encodeURIComponent(collection)}`;

	return (
		<TableRow dropTarget={dragOver} {...dropProps}>
			<TableCell compact />
			{visibleColumns.map((col, idx) => (
				<TableCell key={col.key} grow={col.kind === "title"}>
					{idx === titleColIndex ? (
						<a
							href={href}
							onClick={(event) => {
								event.preventDefault();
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

/** 표 상단의 직속 하위 폴더 한 줄(체크박스 없이 제목 열 시작선에 정렬, 드래그한 글 드롭 대상). */
export function FolderTableRow({
	collection,
	folder,
	visibleColumns,
	titleColIndex,
	actions,
	draggingIds,
	onDropEntries,
}: {
	collection: string;
	folder: Folder;
	visibleColumns: readonly ColumnDef[];
	titleColIndex: number;
	actions: FolderMenuActions;
	draggingIds: readonly string[];
	onDropEntries: (entryIds: string[], folderId: string) => void;
}) {
	const m = useMessages();
	const { dragOver, ...dropProps } = useFolderDropHandlers(draggingIds, folder.id, (ids, targetId) => {
		if (targetId) onDropEntries(ids, targetId);
	});

	return (
		<ContextMenu
			trigger={
				<TableRow dropTarget={dragOver} {...dropProps}>
					<TableCell compact />
					{visibleColumns.map((col, idx) => (
						<TableCell key={col.key} grow={col.kind === "title"}>
							{idx === titleColIndex ? (
								<a
									href={`#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(folder.id)}`}
									onClick={(event) => {
										event.preventDefault();
										actions.onOpenFolder(folder.id);
									}}
									className="inline-flex min-h-6 min-w-6 max-w-full items-center gap-2 rounded-sm font-medium text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
								>
									<Icon icon={FolderIcon} size="sm" />
									<span className="truncate" title={folder.name}>
										{folder.name}
									</span>
								</a>
							) : null}
						</TableCell>
					))}
					<TableCell compact align="end">
						<Menu
							align="end"
							trigger={
								<Button variant="quiet" size="sm" iconOnly aria-label={`${folder.name} ${m.list.more}`}>
									<Icon icon={MoreHorizontal} size="sm" />
								</Button>
							}
						>
							<FolderMenuItems folder={folder} kind="menu" actions={actions} />
						</Menu>
					</TableCell>
				</TableRow>
			}
		>
			<FolderMenuItems folder={folder} kind="context" actions={actions} />
		</ContextMenu>
	);
}

/** 표의 글 한 줄(체크박스 · 스키마 기반 열 · 미번역 라벨 · 우클릭/`…` 메뉴 · 폴더 드래그 이동). */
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
	onDragStartEntries,
	onDragEndEntries,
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
	onDragStartEntries: (ids: string[]) => void;
	onDragEndEntries: () => void;
}) {
	const m = useMessages();
	const rawTitle = titleOf(entry).trim();
	const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
	const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);

	return (
		<ContextMenu
			trigger={
				<TableRow
					selected={selected}
					draggable
					onDragStart={(event) => {
						const ids = selected && selectedIds.size > 0 ? [...selectedIds] : [entry.id];
						writeDraggedEntryIds(event, ids);
						onDragStartEntries(ids);
					}}
					onDragEnd={onDragEndEntries}
				>
					<TableCell compact>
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
											onClick={(event) => {
												event.preventDefault();
												actions.onOpenEntry(entry);
											}}
											className={
												isUntitled
													? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-normal text-muted no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
													: isFallback
														? "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-normal text-label no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
														: "inline-flex min-h-6 min-w-6 max-w-full items-center rounded-sm font-medium text-ink no-underline outline-none focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
											}
										>
											<span className="truncate" title={displayTitle}>
												{displayTitle}
											</span>
										</a>
										{isFallback ? (
											<span className="shrink-0 rounded-xs bg-chip px-1.5 py-0.5 font-mono text-muted text-type-caption">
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
					<TableCell compact align="end">
						<Menu
							align="end"
							trigger={
								<Button variant="quiet" size="sm" iconOnly aria-label={`${displayTitle} ${m.list.more}`}>
									<Icon icon={MoreHorizontal} size="sm" />
								</Button>
							}
						>
							<EntryMenuItems entry={entry} status={status} kind="menu" actions={actions} />
						</Menu>
					</TableCell>
				</TableRow>
			}
		>
			<EntryMenuItems entry={entry} status={status} kind="context" actions={actions} />
		</ContextMenu>
	);
}
