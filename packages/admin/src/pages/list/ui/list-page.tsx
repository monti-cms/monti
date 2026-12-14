import {
	Banner,
	Button,
	ContextMenu,
	EmptyState,
	Icon,
	Menu,
	MenuItem,
	MontiActor,
	PageShell,
	StatusBar,
	Toast,
} from "@monti-cms/ui";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import type { Entry } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DataTableActiveFilters } from "../../../shared/ui/data-table.tsx";
import {
	descendantFolderIds,
	hasPublishedSelection,
	headerCheckState,
	publishableIds,
	resolveRowStatus,
	unpublishableIds,
} from "../model/rows.ts";
import { ListBulkBar, ListPager } from "./list-bars.tsx";
import { buildActiveFilterChips } from "./list-column-controls.tsx";
import { FolderDialog, MoveFolderDialog, TrashConfirmDialog, UnpublishConfirmDialog } from "./list-dialogs.tsx";
import { ListDndProvider } from "./list-dnd.tsx";
import { ListHeader } from "./list-header.tsx";
import { CanvasContextItems } from "./list-menus.tsx";
import { ListSheetGrid } from "./list-sheet-grid.tsx";
import { ListTable } from "./list-table.tsx";
import { useListActions } from "./use-list-actions.ts";
import { useListData } from "./use-list-data.ts";
import { type ListSearchPatch, useListState } from "./use-list-state.ts";

export interface OpenEntryRequest {
	id: string;
	locale: string;
	untranslated: boolean;
}

export interface CreateEntryRequest {
	collection: string;
	locale: string;
	folderId: string | null;
	templateId?: string;
}

export interface ListPageProps {
	collection: string;
	folder?: string;
	q?: string;
	page?: number;
	locale?: string;
	aiLauncher?: ReactNode;
	sidePanel?: ReactNode;
	onSearchChange?: (next: ListSearchPatch) => void;
	onOpenEntry?: (req: OpenEntryRequest) => void;
	onCreateEntry?: (req: CreateEntryRequest) => void;
}

/** 컬렉션 목록 화면(`#/c/:collection`). 표/시트 보기, 폴더 탐색, 다국어, 필터, 열 설정, 단건·일괄 액션을 통합한다. */
export function ListPage({
	collection,
	folder,
	q,
	page,
	locale,
	aiLauncher,
	sidePanel,
	onSearchChange,
	onOpenEntry,
	onCreateEntry,
}: ListPageProps) {
	const m = useMessages();
	const state = useListState({ collection, folder, q, page, locale, onSearchChange });
	const data = useListData({
		collection,
		folder: state.activeFolder,
		selectedLocale: state.selectedLocale,
		search: state.activeQ,
		statusFilter: state.statusFilter,
		fieldFilters: state.fieldFilters,
		sort: state.sort,
		order: state.order,
		page: state.activePage,
		pageSize: state.pageSize,
		savedCols: state.savedCols,
	});
	const actions = useListActions({
		collection,
		folderId: data.currentFolderId,
		selectedLocale: data.locale,
		onClearSelection: state.clearSelection,
		onDeselectId: (id) => state.toggleSelect(id, false),
	});
	const undoBtnRef = useRef<HTMLButtonElement>(null);

	// 실제 total 기준으로 현재 페이지가 범위를 벗어나면 URL·조회 상태를 유효한 마지막 쪽으로 보정한다.
	useEffect(() => {
		if (!data.entriesReady || data.pagination.page === state.activePage) return;
		state.setPage(data.pagination.page);
	}, [data.entriesReady, data.pagination.page, state.activePage, state.setPage]);

	// 삭제·이동 등으로 현재 폴더가 사라진 경우 루트로 복귀한다.
	useEffect(() => {
		if (!data.folderMissing) return;
		state.selectFolder(null);
	}, [data.folderMissing, state.selectFolder]);

	// 되돌리기 가능한 휴지통 토스트가 떠 있을 때 ⌘Z/Ctrl+Z로 즉시 복원하고, 행 소실로 body에 떨어진 포커스를 되돌리기 버튼으로 옮긴다.
	const hasUndo = Boolean(actions.toast?.undoIds && actions.toast.undoIds.length > 0);
	useEffect(() => {
		if (!hasUndo) return;
		const raf = requestAnimationFrame(() => {
			if (document.activeElement === document.body) undoBtnRef.current?.focus();
		});
		const onKeyDown = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.key.toLowerCase() !== "z") return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
			event.preventDefault();
			void actions.undoTrash();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [actions.undoTrash, hasUndo]);

	const handleOpenEntry = (entry: Entry) => {
		const { isFallback } = resolveRowStatus(entry, data.locale);
		onOpenEntry?.({ id: entry.id, locale: data.locale, untranslated: isFallback });
	};
	const handleCreateEntry = (templateId?: string) => {
		onCreateEntry?.({ collection, locale: data.locale, folderId: data.currentFolderId, templateId });
	};

	const effectiveSelectedIds = useMemo(() => {
		if (state.selectedIds.size === 0 || data.isTransitioning) return new Set<string>();
		const visible = new Set(data.entries.map((entry) => entry.id));
		const next = new Set<string>();
		for (const id of state.selectedIds) {
			if (visible.has(id)) next.add(id);
		}
		return next;
	}, [data.entries, data.isTransitioning, state.selectedIds]);

	const checkState = headerCheckState(data.entries, effectiveSelectedIds);
	const bulkAllIds = [...effectiveSelectedIds];
	const isEmptyCollection =
		!data.isLoading &&
		!data.isError &&
		!data.isTransitioning &&
		!data.filtering &&
		data.total === 0 &&
		data.entries.length === 0 &&
		data.childFolders.length === 0;
	const isNoMatch = !data.isLoading && !data.isError && data.filtering && data.entries.length === 0;
	const activeFilterChips = buildActiveFilterChips({
		columns: data.orderedColumns,
		statusFilter: state.statusFilter,
		fieldFilters: state.fieldFilters,
		filterOptions: data.filterOptions,
		statusLabels: m.list.statusLabels,
		filterRemoveLabel: m.list.filterRemove,
		onClearStatus: () => state.setStatusFilter(undefined),
		onClearField: (key) => state.setFieldFilter(key, []),
	});

	const canvasActions = {
		collectionLabel: data.collectionLabel,
		templates: data.templates,
		onCreateEntry: handleCreateEntry,
		onNewFolder: actions.openCreateFolder,
	};
	const folderActions = {
		onOpenFolder: state.selectFolder,
		onRenameFolder: actions.openRenameFolder,
		onMoveFolder: actions.openMoveFolder,
		onTrashFolder: actions.requestTrashFolder,
	};
	const entryActions = {
		onOpenEntry: handleOpenEntry,
		onPublishEntry: actions.publishOne,
		onUnpublishEntry: actions.unpublishOne,
		onDuplicateEntry: actions.duplicateOne,
		onMoveEntry: actions.openMoveEntry,
		onTrashEntry: actions.requestTrashEntry,
	};

	return (
		<PageShell
			header={
				<ListHeader
					collectionLabel={data.collectionLabel}
					schemaReady={data.schemaReady}
					folders={data.allFolders}
					currentFolderId={data.currentFolderId}
					breadcrumbs={data.breadcrumbs}
					locales={data.locales}
					selectedLocale={data.locale}
					view={state.view}
					searchQuery={state.activeQ ?? ""}
					onSelectFolder={state.selectFolder}
					onSelectLocale={state.selectLocale}
					onSelectView={state.setView}
					onCreateEntry={() => handleCreateEntry()}
					onSearchSubmit={state.submitSearch}
				/>
			}
			statusBar={
				<StatusBar
					start={
						!data.isLoading && !data.isError && data.total > 0 ? (
							<ListPager
								page={data.pagination.page}
								totalPages={data.pagination.totalPages}
								pageSize={state.pageSize}
								onPageChange={state.setPage}
								onPageSizeChange={state.setPageSize}
							/>
						) : undefined
					}
					assistant={aiLauncher}
				/>
			}
			floatingBar={
				effectiveSelectedIds.size > 0 ? (
					<ListBulkBar
						count={effectiveSelectedIds.size}
						pending={actions.pending || data.isTransitioning}
						folders={data.allFolders}
						allIds={bulkAllIds}
						publishIds={publishableIds(data.entries, effectiveSelectedIds, data.locale)}
						unpublishIds={unpublishableIds(data.entries, effectiveSelectedIds, data.locale)}
						hasPublished={hasPublishedSelection(data.entries, effectiveSelectedIds)}
						onClear={state.clearSelection}
						onBulkMove={actions.bulkMove}
						onBulkPublish={actions.bulkPublish}
						onBulkUnpublish={actions.bulkUnpublish}
						onBulkTrash={actions.requestTrashBulk}
					/>
				) : undefined
			}
			toast={
				actions.toast ? (
					<Toast>
						<span>{actions.toast.message}</span>
						{actions.toast.undoIds && actions.toast.undoIds.length > 0 ? (
							<Button
								ref={undoBtnRef}
								variant="secondary"
								size="sm"
								disabled={actions.pending}
								onClick={actions.undoTrash}
							>
								{m.list.undo}
							</Button>
						) : null}
					</Toast>
				) : undefined
			}
			sidePanel={sidePanel}
		>
			{!data.isLoading && !data.isError ? (
				<DataTableActiveFilters
					chips={activeFilterChips}
					clearAllLabel={m.list.filterClear}
					onClearAll={state.clearAllFilters}
				/>
			) : null}
			{data.isLoading ? (
				<output
					data-slot="list-loading"
					className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu"
				>
					{m.list.loading}
				</output>
			) : data.isError ? (
				<div className="py-6">
					<Banner tone="error">
						<div className="flex items-center justify-between gap-3">
							<span>{m.list.loadErrorTitle}</span>
							<Button variant="secondary" size="sm" onClick={() => data.refetchEntries()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				</div>
			) : isEmptyCollection ? (
				<ContextMenu
					trigger={
						<div data-slot="list-empty-canvas" className="flex min-h-60 flex-1 items-center justify-center py-20">
							<EmptyState
								illustration={<MontiActor pose="standing" size="xl" />}
								title={m.list.empty.title}
								description={m.list.empty.description}
								action={
									<>
										<Button variant="brand" onClick={() => handleCreateEntry()}>
											{m.list.createItem(data.collectionLabel)}
										</Button>
										{data.templates.length > 0 ? (
											<Menu
												trigger={
													<Button variant="secondary">
														{m.list.startFromTemplate}
														<Icon icon={ChevronDown} size="sm" />
													</Button>
												}
											>
												{data.templates.map((tpl) => (
													<MenuItem key={tpl.id} onClick={() => handleCreateEntry(tpl.id)}>
														{tpl.name}
													</MenuItem>
												))}
											</Menu>
										) : null}
									</>
								}
							/>
						</div>
					}
				>
					<CanvasContextItems {...canvasActions} />
				</ContextMenu>
			) : isNoMatch && state.view === "sheet" ? (
				<ContextMenu
					trigger={
						<div data-slot="list-empty-canvas" className="flex min-h-60 flex-1 items-center justify-center py-20">
							<EmptyState
								title={m.list.noMatch.title}
								description={m.list.noMatch.description}
								action={
									<Button variant="secondary" onClick={state.clearAllFilters}>
										{m.list.noMatch.clear}
									</Button>
								}
							/>
						</div>
					}
				>
					<CanvasContextItems {...canvasActions} />
				</ContextMenu>
			) : (
				<ListDndProvider
					onDropEntriesOnFolder={(entryIds, targetFolderId) => {
						void actions.moveEntriesToFolder(entryIds, targetFolderId);
					}}
					onDropFolderOnFolder={(folderId, targetParentId) => {
						void actions.moveFolderToParent(folderId, targetParentId);
					}}
				>
					{state.view === "sheet" ? (
						<ListSheetGrid
							collection={collection}
							inSubfolder={data.currentFolderId !== null && !data.filtering}
							parentFolderId={data.breadcrumbs.length >= 2 ? (data.breadcrumbs.at(-2)?.id ?? null) : null}
							folders={data.childFolders}
							entries={data.entries}
							columns={data.columns}
							selectedLocale={data.locale}
							selectedIds={effectiveSelectedIds}
							mediaLookup={data.mediaLookup}
							canvasActions={canvasActions}
							folderActions={folderActions}
							entryActions={entryActions}
							onToggleSelect={state.toggleSelect}
							onSelectFolder={state.selectFolder}
							transitioning={data.isTransitioning}
						/>
					) : (
						<ListTable
							collection={collection}
							orderedColumns={data.orderedColumns}
							visibleColumns={data.visibleColumns}
							hiddenColumns={data.hiddenColumns}
							columnWidths={state.savedCols?.widths}
							inSubfolder={data.currentFolderId !== null && !data.filtering}
							parentFolderId={data.breadcrumbs.length >= 2 ? (data.breadcrumbs.at(-2)?.id ?? null) : null}
							folders={data.childFolders}
							entries={data.entries}
							selectedLocale={data.locale}
							isMultilingual={data.isMultilingual}
							selectedIds={effectiveSelectedIds}
							checkState={checkState}
							sort={state.sort}
							order={state.order}
							statusFilter={state.statusFilter}
							fieldFilters={state.fieldFilters}
							filterOptions={data.filterOptions}
							relationLookup={data.relationLookup}
							canvasActions={canvasActions}
							folderActions={folderActions}
							entryActions={entryActions}
							onToggleSelectAll={(checked) =>
								state.toggleSelectAll(
									data.entries.map((entry) => entry.id),
									checked,
								)
							}
							onToggleSelect={state.toggleSelect}
							onSort={state.toggleSort}
							onSortSelect={state.setColumnSort}
							onStatusFilterChange={state.setStatusFilter}
							onFieldFilterChange={state.setFieldFilter}
							onToggleColumn={(key) => state.toggleColumn(data.columns, key)}
							onMoveColumn={(key, direction) => state.moveColumn(data.columns, key, direction)}
							onResizeColumns={(widths) => state.setColumnWidths(data.columns, widths)}
							onResetColumnWidths={() => state.resetColumnWidths(data.columns)}
							onResetColumns={state.resetColumns}
							onSelectFolder={state.selectFolder}
							transitioning={data.isTransitioning}
							emptyState={
								isNoMatch ? (
									<EmptyState
										illustration={<MontiActor pose="melted" size="xl" />}
										ground={false}
										title={m.list.noMatch.title}
										description={m.list.noMatch.description}
										action={
											<Button variant="secondary" onClick={state.clearAllFilters}>
												{m.list.noMatch.clear}
											</Button>
										}
									/>
								) : undefined
							}
						/>
					)}
				</ListDndProvider>
			)}

			<FolderDialog
				state={actions.folderDialog}
				pending={actions.pending}
				serverError={actions.folderError}
				onClose={actions.closeFolderDialog}
				onSubmit={actions.submitFolder}
			/>
			<MoveFolderDialog
				open={actions.moveEntry !== null || actions.moveFolder !== null}
				folders={data.allFolders}
				currentFolderId={actions.moveFolder ? actions.moveFolder.parent_id : (actions.moveEntry?.folder_id ?? null)}
				disabledFolderIds={actions.moveFolder ? descendantFolderIds(data.allFolders, actions.moveFolder.id) : undefined}
				pending={actions.pending}
				onClose={actions.closeMoveDialog}
				onSelect={actions.moveSingleToFolder}
			/>
			<TrashConfirmDialog
				state={actions.trashConfirm}
				onClose={actions.closeTrashConfirm}
				onConfirm={actions.confirmTrash}
			/>
			<UnpublishConfirmDialog
				state={actions.unpublishConfirm}
				pending={actions.pending}
				onClose={actions.closeUnpublishConfirm}
				onConfirm={actions.confirmUnpublish}
			/>
		</PageShell>
	);
}
