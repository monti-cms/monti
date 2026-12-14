import { PageShell } from "@monti-cms/ui";
import { type ReactNode, useEffect, useMemo } from "react";
import type { Entry } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DataTableActiveFilters } from "../../../shared/ui/data-table.tsx";
import { normalizeSearch } from "../model/query.ts";
import {
	hasPublishedSelection,
	headerCheckState,
	publishableIds,
	resolveRowStatus,
	unpublishableIds,
} from "../model/rows.ts";
import { buildActiveFilterChips } from "./list-column-controls.tsx";
import { ListDndProvider } from "./list-dnd.tsx";
import { ListBulkBar, ListFooterBar } from "./list-footer-bar.tsx";
import { ListHeader } from "./list-header.tsx";
import { ListPageDialogs } from "./list-page-dialogs.tsx";
import { ListSheetGrid } from "./list-sheet-grid.tsx";
import { ListEmptyCanvas, ListEmptyCollection, ListLoadError, ListLoading, ListNoMatch } from "./list-states.tsx";
import { ListTable } from "./list-table.tsx";
import { ListToast } from "./list-toast.tsx";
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
	sidebarToggle?: ReactNode;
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
	sidebarToggle,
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
			bottomBar={aiLauncher}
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
					sidebarToggle={sidebarToggle}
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
					<ListToast toast={actions.toast} pending={actions.pending} onUndo={actions.undoTrash} />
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
				<ListLoading />
			) : data.isError ? (
				<ListLoadError onRetry={() => data.refetchEntries()} />
			) : isEmptyCollection ? (
				<ListEmptyCanvas canvasActions={canvasActions}>
					<ListEmptyCollection collectionLabel={data.collectionLabel} onCreate={() => handleCreateEntry()} />
				</ListEmptyCanvas>
			) : isNoMatch && state.view === "sheet" ? (
				<ListEmptyCanvas canvasActions={canvasActions}>
					<ListNoMatch onClear={state.clearAllFilters} />
				</ListEmptyCanvas>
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
							emptyState={isNoMatch ? <ListNoMatch onClear={state.clearAllFilters} /> : undefined}
						/>
					)}
				</ListDndProvider>
			)}

			<ListPageDialogs actions={actions} folders={data.allFolders} />
		</PageShell>
	);
}
