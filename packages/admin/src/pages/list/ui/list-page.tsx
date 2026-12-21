import { PageShell } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Entry } from "../../../data/types.ts";
import { FOLDER_LIMIT } from "../../../entities/folder/model/shelf.ts";
import { useFolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import { StatusBarScope } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { PublishCopyScope, usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { DataTableActiveFilters } from "../../../shared/ui/data-table.tsx";
import {
	hasPublishedSelection,
	headerCheckState,
	publishableIds,
	resolveRowStatus,
	unpublishableIds,
} from "../model/rows.ts";
import { ListBulkBar, ListStatusBar } from "./list-bars.tsx";
import { buildActiveFilterChips } from "./list-column-controls.tsx";
import { ListDndProvider } from "./list-dnd.tsx";
import { ListHeader } from "./list-header.tsx";
import { ListPageDialogs } from "./list-page-dialogs.tsx";
import { ListSheetGrid } from "./list-sheet-grid.tsx";
import { ListEmptyCanvas, ListEmptyCollection, ListLoadError, ListLoading, listEmptyNotice } from "./list-states.tsx";
import { ListTable } from "./list-table.tsx";
import { ListToast } from "./list-toast.tsx";
import { type UseListActionsInput, useListActions } from "./use-list-actions.ts";
import { useListData } from "./use-list-data.ts";
import { useListScopeGuards, useListSelection } from "./use-list-guards.ts";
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
	sidePanel?: ReactNode;
	onSearchChange: (next: ListSearchPatch, options?: SearchChangeOptions) => void;
	onOpenEntry?: (req: OpenEntryRequest) => void;
	onCreateEntry?: (req: CreateEntryRequest) => void;
}

/**
 * 컬렉션 목록 화면(`#/c/:collection`). 컬렉션이 바뀌면 통째로 다시 그려 필터·정렬·선택을 비운다(`ADM-LST-30`). 잠금과 알림은 바깥에 두어 남긴다.
 * 언어 메뉴 · 쪽 이동은 앱 공통 상태 줄에 선다(앱 틀 밖이면 화면 아래에 따로 선다).
 */
export function ListPage(props: ListPageProps) {
	return (
		<StatusBarScope>
			<PublishCopyScope collection={props.collection}>
				<ListPageWrites {...props} />
			</PublishCopyScope>
		</StatusBarScope>
	);
}

function ListPageWrites(props: ListPageProps) {
	const lock = useWriteLock();
	const notice = useNotice<string[]>({ plainMs: 3500, undoMs: 6000 });
	return <ListPageBody key={props.collection} {...props} writes={{ lock, notice }} />;
}

/** 표/시트 보기, 폴더 탐색, 다국어, 필터, 열 설정, 단건·일괄 액션을 통합한다. */
function ListPageBody({
	collection,
	folder,
	q,
	page,
	locale,
	sidePanel,
	onSearchChange,
	onOpenEntry,
	onCreateEntry,
	writes,
}: ListPageProps & { writes: Pick<UseListActionsInput, "lock" | "notice"> }) {
	const m = useMessages();
	const copy = usePublishCopy();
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
	const selection = useListSelection(data);
	const actions = useListActions({
		collection,
		folderId: data.currentFolderId,
		selectedLocale: data.locale,
		...writes,
		onClearSelection: selection.clear,
		onDeselectId: (id) => selection.toggle(id, false),
	});

	useListScopeGuards(data, state);
	// 열린 창이나 메뉴가 없을 때 Escape 키로 선택을 해제한다(`ADM-LST-21.3`).
	useEscapeKey(selection.selectedIds.size > 0, selection.clear);

	const handleOpenEntry = (entry: Entry) => {
		const { isFallback } = resolveRowStatus(entry, data.locale);
		onOpenEntry?.({ id: entry.id, locale: data.locale, untranslated: isFallback });
	};
	const handleCreateEntry = (templateId?: string) =>
		onCreateEntry?.({ collection, locale: data.locale, folderId: data.currentFolderId, templateId });

	const effectiveSelectedIds = selection.selectedIds;
	const folderListing = useFolderListing({
		scopeId: data.currentFolderId,
		inSubfolder: data.currentFolderId !== null && !data.filtering,
		parentFolderId: data.breadcrumbs.at(-2)?.id ?? null,
		children: data.childFolders,
		limit: state.view === "sheet" ? FOLDER_LIMIT.shelf : FOLDER_LIMIT.table,
		keepId: actions.folders.keepId,
	});
	const ready = data.view !== "loading" && data.view !== "error";
	const emptyState = listEmptyNotice(data.view, state.clearAllFilters);
	const activeFilterChips = buildActiveFilterChips({
		columns: data.orderedColumns,
		statusFilter: state.statusFilter,
		fieldFilters: state.fieldFilters,
		filterOptions: data.filterOptions,
		statusLabels: copy.statusLabels,
		filterRemoveLabel: m.list.filterRemove,
		onClearStatus: () => state.setStatusFilter([]),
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
		onRenameFolder: actions.folders.openRename,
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
					view={state.view}
					searchQuery={state.activeQ ?? ""}
					count={data.entriesReady || data.isTransitioning ? data.total : undefined}
					onSelectFolder={state.selectFolder}
					onSelectView={state.setView}
					onCreateEntry={() => handleCreateEntry()}
					onSearchSubmit={state.submitSearch}
				/>
			}
			flushBottom
			floatingBar={
				effectiveSelectedIds.size > 0 ? (
					<ListBulkBar
						count={effectiveSelectedIds.size}
						pending={actions.pending}
						folders={data.allFolders}
						allIds={[...effectiveSelectedIds]}
						publishIds={publishableIds(data.entries, effectiveSelectedIds, data.locale)}
						unpublishIds={unpublishableIds(data.entries, effectiveSelectedIds, data.locale)}
						hasPublished={hasPublishedSelection(data.entries, effectiveSelectedIds)}
						onClear={selection.clear}
						onBulkMove={actions.moveEntries}
						onBulkPublish={actions.bulkPublish}
						onBulkUnpublish={actions.bulkUnpublish}
						onBulkTrash={actions.requestTrashBulk}
					/>
				) : undefined
			}
			toast={
				writes.notice.notice ? (
					<ListToast notice={writes.notice.notice} pending={actions.pending} onUndo={actions.undoTrash} />
				) : undefined
			}
			sidePanel={sidePanel}
		>
			{ready ? (
				<DataTableActiveFilters
					chips={activeFilterChips}
					clearAllLabel={m.list.filterClear}
					onClearAll={state.clearAllFilters}
				/>
			) : null}
			{data.view === "loading" ? (
				<ListLoading />
			) : data.view === "error" ? (
				<ListLoadError onRetry={() => data.refetchEntries()} />
			) : data.view === "empty" ? (
				<ListEmptyCanvas canvasActions={canvasActions}>
					<ListEmptyCollection
						collectionLabel={data.collectionLabel}
						templates={data.templates}
						onCreate={handleCreateEntry}
					/>
				</ListEmptyCanvas>
			) : (
				<ListDndProvider
					onDropEntriesOnFolder={(entryIds, targetFolderId) => {
						void actions.moveEntries(entryIds, targetFolderId);
					}}
					onDropFolderOnFolder={(folderId, targetParentId) => {
						void actions.moveFolderToParent(folderId, targetParentId);
					}}
				>
					{state.view === "sheet" ? (
						<ListSheetGrid
							collection={collection}
							folderListing={folderListing}
							entries={data.entries}
							columns={data.columns}
							selectedLocale={data.locale}
							selectedIds={effectiveSelectedIds}
							mediaLookup={data.mediaLookup}
							canvasActions={canvasActions}
							folderActions={folderActions}
							entryActions={entryActions}
							onToggleSelect={selection.toggle}
							onSelectFolder={state.selectFolder}
							transitioning={data.isTransitioning}
							emptyState={emptyState}
						/>
					) : (
						<ListTable
							collection={collection}
							orderedColumns={data.orderedColumns}
							visibleColumns={data.visibleColumns}
							hiddenColumns={data.hiddenColumns}
							columnWidths={state.savedCols?.widths}
							folderListing={folderListing}
							entries={data.entries}
							selectedLocale={data.locale}
							isMultilingual={data.isMultilingual}
							selectedIds={effectiveSelectedIds}
							checkState={headerCheckState(data.entries, effectiveSelectedIds)}
							sort={state.sort}
							order={state.order}
							statusFilter={state.statusFilter}
							fieldFilters={state.fieldFilters}
							filterOptions={data.filterOptions}
							relationLookup={data.relationLookup}
							canvasActions={canvasActions}
							folderActions={folderActions}
							entryActions={entryActions}
							onToggleSelectAll={selection.toggleAll}
							onToggleSelect={selection.toggle}
							onSort={state.toggleSort}
							onSortSelect={state.setColumnSort}
							onStatusFilterChange={state.setStatusFilter}
							onFieldFilterChange={state.setFieldFilter}
							onToggleColumn={(key) => state.toggleColumn(data.columns, key)}
							onMoveColumn={(key, direction) => state.moveColumn(data.columns, key, direction)}
							onResizeColumns={(widths) => state.setColumnWidths(data.columns, widths)}
							onResetColumnWidths={state.resetColumnWidths}
							onResetColumns={state.resetColumns}
							onSelectFolder={state.selectFolder}
							transitioning={data.isTransitioning}
							emptyState={emptyState}
						/>
					)}
				</ListDndProvider>
			)}

			<ListPageDialogs actions={actions} folders={data.allFolders} />
			<ListStatusBar
				collection={collection}
				locales={data.locales}
				locale={data.locale}
				onSelectLocale={state.selectLocale}
				sidePanelOpen={Boolean(sidePanel)}
				pager={
					ready
						? {
								page: data.pagination.page,
								totalPages: data.pagination.totalPages,
								pageSize: state.pageSize,
								onPageChange: state.setPage,
								onPageSizeChange: state.setPageSize,
							}
						: undefined
				}
			/>
		</PageShell>
	);
}
