import { Banner, Button, EmptyState, PageShell, Toast } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Entry } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DataTableActiveFilters } from "../../../shared/ui/data-table.tsx";
import { normalizeSearch } from "../model/query.ts";
import {
	descendantFolderIds,
	hasPublishedSelection,
	headerCheckState,
	publishableIds,
	resolveRowStatus,
	unpublishableIds,
} from "../model/rows.ts";
import { buildActiveFilterChips } from "./list-column-controls.tsx";
import { FolderDialog, MoveFolderDialog, TrashConfirmDialog } from "./list-dialogs.tsx";
import { ListDndProvider } from "./list-dnd.tsx";
import { ListBulkBar, ListFooterBar } from "./list-footer-bar.tsx";
import { ListHeader } from "./list-header.tsx";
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
	sidebarToggle?: ReactNode;
	aiLauncher?: ReactNode;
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
	sidebarToggle,
	aiLauncher,
	onSearchChange,
	onOpenEntry,
	onCreateEntry,
}: ListPageProps) {
	const m = useMessages();
	const state = useListState({ collection, folder, q, page, onSearchChange });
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
	});

	const handleOpenEntry = (entry: Entry) => {
		const { isFallback } = resolveRowStatus(entry, data.locale);
		onOpenEntry?.({ id: entry.id, locale: data.locale, untranslated: isFallback });
	};
	const handleCreateEntry = (templateId?: string) => {
		onCreateEntry?.({ collection, locale: data.locale, folderId: data.currentFolderId, templateId });
	};

	const checkState = headerCheckState(data.entries, state.selectedIds);
	const bulkAllIds = data.entries.filter((entry) => state.selectedIds.has(entry.id)).map((entry) => entry.id);
	const isEmptyCollection =
		!data.isLoading && !data.isError && !data.filtering && data.entries.length === 0 && data.childFolders.length === 0;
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
					isLoading={data.isLoading}
					total={data.total}
					folders={data.allFolders}
					currentFolderId={data.currentFolderId}
					breadcrumbs={data.breadcrumbs}
					locales={data.locales}
					selectedLocale={data.locale}
					view={state.view}
					searchQuery={state.activeQ ?? ""}
					sidebarToggle={sidebarToggle}
					aiLauncher={aiLauncher}
					onSelectFolder={state.selectFolder}
					onSelectLocale={state.selectLocale}
					onSelectView={state.setView}
					onCreateEntry={() => handleCreateEntry()}
					onSearchSubmit={state.submitSearch}
				/>
			}
			footer={
				!data.isLoading && !data.isError && data.total > 0 ? (
					<ListFooterBar
						from={data.pagination.from}
						to={data.pagination.to}
						total={data.total}
						page={data.pagination.page}
						totalPages={data.pagination.totalPages}
						pageSize={state.pageSize}
						activeFilterCount={data.activeFilterCount}
						hasSearch={normalizeSearch(state.activeQ) !== undefined}
						onPageChange={state.setPage}
						onPageSizeChange={state.setPageSize}
						onClearAllFilters={state.clearAllFilters}
					/>
				) : undefined
			}
			floatingBar={
				state.selectedIds.size > 0 ? (
					<ListBulkBar
						count={state.selectedIds.size}
						pending={actions.pending}
						folders={data.allFolders}
						allIds={bulkAllIds}
						publishIds={publishableIds(data.entries, state.selectedIds, data.locale)}
						unpublishIds={unpublishableIds(data.entries, state.selectedIds, data.locale)}
						hasPublished={hasPublishedSelection(data.entries, state.selectedIds)}
						onClear={state.clearSelection}
						onBulkMove={actions.bulkMove}
						onBulkPublish={actions.bulkPublish}
						onBulkUnpublish={actions.bulkUnpublish}
						onBulkTrash={actions.requestTrashBulk}
					/>
				) : undefined
			}
		>
			{!data.isLoading && !data.isError ? (
				<DataTableActiveFilters
					chips={activeFilterChips}
					clearAllLabel={m.list.filterClear}
					onClearAll={state.clearAllFilters}
				/>
			) : null}
			{data.isLoading ? (
				<output data-slot="list-loading" className="flex items-center justify-center py-20 text-label text-type-menu">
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
				<div className="flex flex-1 items-center justify-center py-20">
					<EmptyState
						title={m.list.empty.title}
						description={m.list.empty.description}
						action={
							<Button variant="primary" onClick={() => handleCreateEntry()}>
								{m.list.create}
							</Button>
						}
					/>
				</div>
			) : isNoMatch && state.view === "sheet" ? (
				<div className="flex flex-1 items-center justify-center py-20">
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
							selectedIds={state.selectedIds}
							mediaLookup={data.mediaLookup}
							canvasActions={canvasActions}
							folderActions={folderActions}
							entryActions={entryActions}
							onToggleSelect={state.toggleSelect}
							onSelectFolder={state.selectFolder}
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
							selectedIds={state.selectedIds}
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
							onStatusFilterChange={state.setStatusFilter}
							onFieldFilterChange={state.setFieldFilter}
							onToggleColumn={(key) => state.toggleColumn(data.columns, key)}
							onMoveColumn={(key, direction) => state.moveColumn(data.columns, key, direction)}
							onResizeColumns={(widths) => state.setColumnWidths(data.columns, widths)}
							onResetColumnWidths={() => state.resetColumnWidths(data.columns)}
							onResetColumns={state.resetColumns}
							onSelectFolder={state.selectFolder}
							emptyState={
								isNoMatch ? (
									<EmptyState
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

			{actions.toast ? (
				<div className="fixed end-6 bottom-6 z-40">
					<Toast>
						<span>{actions.toast.message}</span>
						{actions.toast.undoIds && actions.toast.undoIds.length > 0 ? (
							<Button variant="quiet" size="xs" disabled={actions.pending} onClick={actions.undoTrash}>
								{m.list.undo}
							</Button>
						) : null}
					</Toast>
				</div>
			) : null}
		</PageShell>
	);
}
