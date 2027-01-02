import { PageShell } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { moveRequest } from "../../../entities/folder/model/mixed-selection.ts";
import { LoadMoreItems } from "../../../entities/folder/ui/load-more-items.tsx";
import { StatusBarScope, useStatusBarFloatingBar } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { PublishCopyScope, usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import type { CaptureOwnSave, CapturePublicationDeselect } from "../../../shared/api/publication-review.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { useLatestActions } from "../../../shared/lib/use-latest-actions.ts";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { BulkContextMenuProvider } from "../../../shared/ui/bulk-context-menu.tsx";
import { DataTableActiveFilters } from "../../../shared/ui/data-table.tsx";
import { ReadRefreshNotice } from "../../../shared/ui/read-refresh-notice.tsx";
import { ScopeScroll } from "../../../shared/ui/scope-scroll.tsx";
import type { ListSearch } from "../model/query.ts";
import { resolveRowStatus } from "../model/rows.ts";
import { ListBulkBar, ListBulkContextMenu, ListStatusBar } from "./list-bars.tsx";
import { buildActiveFilterChips } from "./list-column-controls.tsx";
import { ListDndProvider } from "./list-dnd.tsx";
import { ListHeader } from "./list-header.tsx";
import { ListPageDialogs } from "./list-page-dialogs.tsx";
import { ListSheetGrid } from "./list-sheet-grid.tsx";
import { ListEmptyCanvas, ListEmptyCollection, ListLoadError, ListLoading, listEmptyNotice } from "./list-states.tsx";
import { ListTable } from "./list-table.tsx";
import { ListToast, type ListUndo } from "./list-toast.tsx";
import { type UseListActionsInput, useListActions } from "./use-list-actions.ts";
import { useListData } from "./use-list-data.ts";
import { useListScopeGuards } from "./use-list-guards.ts";
import { useListState } from "./use-list-state.ts";
import { useReviewedSelection } from "./use-reviewed-selection.ts";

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

/** 목록의 조건(폴더 · 검색 · 필터 · 정렬 · 언어)은 모두 주소에서 받는다. */
export interface ListPageProps extends ListSearch {
	collection: string;
	sidePanel?: (captureOwnSave: CaptureOwnSave, capturePublicationDeselect: CapturePublicationDeselect) => ReactNode;
	onSearchChange: (next: ListSearch, options?: SearchChangeOptions) => void;
	onOpenEntry?: (req: OpenEntryRequest) => void;
	onCreateEntry?: (req: CreateEntryRequest) => void;
}

/**
 * 컬렉션 목록 화면(`/c/:collection`). 컬렉션이 바뀌면 통째로 다시 그려 선택과 열린 창을 비운다(`ADM-LST-30`). 잠금과 알림은 바깥에 두어 남긴다.
 * 언어 메뉴는 앱 공통 상태 줄에 선다(앱 틀 밖이면 화면 아래에 따로 선다).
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
	const notice = useNotice<ListUndo>({ plainMs: 3500, undoMs: 6000 });
	return <ListPageBody key={props.collection} {...props} writes={{ lock, notice }} />;
}

/** 표/시트 보기, 폴더 탐색, 다국어, 필터, 열 설정, 단건·일괄 액션을 통합한다. */
function ListPageBody({
	collection,
	sidePanel,
	onSearchChange,
	onOpenEntry,
	onCreateEntry,
	writes,
	...search
}: ListPageProps & { writes: Pick<UseListActionsInput, "lock" | "notice"> }) {
	const m = useMessages();
	const copy = usePublishCopy();
	const state = useListState({ collection, search, onSearchChange });
	const data = useListData({ collection, place: state.place, savedCols: state.savedCols });
	const { filters } = data;
	const selection = useReviewedSelection(
		{
			scope: data.selectionScope,
			folders: data.folderListing.folders,
			items: data.entries,
			transitioning: data.isTransitioning,
		},
		data.locale,
	);
	const { selectedIds, selected } = selection;
	const actions = useListActions({
		collection,
		folderId: data.currentFolderId,
		...writes,
		onClearSelection: selection.clear,
		onDeselect: selection.deselect,
		onCaptureDeselect: selection.captureDeselect,
	});

	useListScopeGuards(data, state);
	// 열린 창이나 메뉴가 없을 때 Escape 키로 선택을 해제한다(`ADM-LST-21.3`).
	useEscapeKey(selectedIds.size > 0, selection.clear);

	const handleOpenEntry = (entry: Entry) => {
		const { isFallback } = resolveRowStatus(entry, data.locale);
		onOpenEntry?.({ id: entry.id, locale: data.locale, untranslated: isFallback });
	};
	const handleCreateEntry = (templateId?: string) =>
		onCreateEntry?.({ collection, locale: data.locale, folderId: data.currentFolderId, templateId });

	useStatusBarFloatingBar(selectedIds.size > 0);
	const ready = data.view !== "loading" && data.view !== "error";
	const emptyState = listEmptyNotice(data.view, state.clearAllFilters);
	const loadMore = data.listRefetchFailed ? undefined : <LoadMoreItems more={data.more} />;
	const activeFilterChips = buildActiveFilterChips({
		columns: data.orderedColumns,
		statusFilter: filters.status,
		fieldFilters: filters.fieldFilters,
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
	const folderActions = useLatestActions({
		onOpenFolder: state.selectFolder,
		onRenameFolder: actions.folders.openRename,
		onMoveFolder: actions.openMoveFolder,
		onTrashFolder: actions.requestTrashFolder,
	});
	const entryActions = useLatestActions({
		onOpenEntry: handleOpenEntry,
		onPublishEntry: actions.publishOne,
		onUnpublishEntry: actions.unpublishOne,
		onDuplicateEntry: actions.duplicateOne,
		onMoveEntry: actions.openMoveEntry,
		onTrashEntry: actions.requestTrashEntry,
	});

	const { publishReviews, unpublishReviews } = selection;
	const bulkContextMenu =
		selectedIds.size > 1 ? (
			<ListBulkContextMenu
				count={selectedIds.size}
				pending={actions.pending}
				publishReviews={publishReviews}
				unpublishReviews={unpublishReviews}
				onBulkMove={() => actions.openMoveSelection(selected)}
				onBulkPublish={actions.bulkPublish}
				onBulkUnpublish={actions.bulkUnpublish}
				onBulkTrash={() => actions.requestTrashSelection(selected)}
			/>
		) : undefined;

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
					searchQuery={state.place.q ?? ""}
					count={data.entriesReady || data.isTransitioning ? data.total : undefined}
					onSelectFolder={state.selectFolder}
					onSelectView={state.setView}
					onCreateEntry={() => handleCreateEntry()}
					onSearchSubmit={state.submitSearch}
				/>
			}
			flushBottom
			floatingBar={
				selectedIds.size > 0 ? (
					<ListBulkBar
						count={selectedIds.size}
						pending={actions.pending}
						publishReviews={publishReviews}
						unpublishReviews={unpublishReviews}
						onClear={selection.clear}
						onBulkMove={() => actions.openMoveSelection(selected)}
						onBulkPublish={actions.bulkPublish}
						onBulkUnpublish={actions.bulkUnpublish}
						onBulkTrash={() => actions.requestTrashSelection(selected)}
					/>
				) : undefined
			}
			toast={
				writes.notice.notice ? (
					<ListToast notice={writes.notice.notice} pending={actions.pending} onUndo={actions.undoTrash} />
				) : undefined
			}
			sidePanel={sidePanel?.(selection.captureOwnSave, selection.captureDeselect)}
		>
			{ready ? (
				<DataTableActiveFilters
					chips={activeFilterChips}
					clearAllLabel={m.list.filterClear}
					onClearAll={state.clearAllFilters}
				/>
			) : null}
			{ready ? <ScopeScroll scope={data.selectionScope} /> : null}
			{ready ? <ReadRefreshNotice state={data.readState} /> : null}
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
					selectedIds={selectedIds}
					onDrop={(ids, targetFolderId) => {
						// 고르지 않은 것도 끌 수 있으므로, 고른 것이 아니라 목록에 있는 것에서 찾는다.
						const dragged = ({ id }: Folder | Entry) => ids.includes(id);
						const request = moveRequest(data.folderListing.folders.filter(dragged), data.entries.filter(dragged));
						void actions.move(request, targetFolderId);
					}}
				>
					<BulkContextMenuProvider menu={bulkContextMenu}>
						{state.view === "sheet" ? (
							<ListSheetGrid
								collection={collection}
								schema={data.schema}
								folderListing={data.folderListing}
								entries={data.entries}
								columns={data.columns}
								selectedLocale={data.locale}
								selectedIds={selectedIds}
								mediaLookup={data.mediaLookup}
								outdatedCounts={data.outdatedCounts}
								canvasActions={canvasActions}
								folderActions={folderActions}
								entryActions={entryActions}
								onToggleSelect={selection.toggle}
								onSelectFolder={state.selectFolder}
								transitioning={data.isTransitioning}
								emptyState={emptyState}
								loadMore={loadMore}
							/>
						) : (
							<ListTable
								collection={collection}
								schema={data.schema}
								orderedColumns={data.orderedColumns}
								visibleColumns={data.visibleColumns}
								hiddenColumns={data.hiddenColumns}
								columnWidths={state.savedCols?.widths}
								folderListing={data.folderListing}
								entries={data.entries}
								selectedLocale={data.locale}
								isMultilingual={data.isMultilingual}
								selectedIds={selectedIds}
								sort={filters.sort}
								order={filters.order}
								statusFilter={filters.status}
								fieldFilters={filters.fieldFilters}
								filterOptions={data.filterOptions}
								relationLookup={data.relationLookup}
								outdatedCounts={data.outdatedCounts}
								canvasActions={canvasActions}
								folderActions={folderActions}
								entryActions={entryActions}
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
								loadMore={loadMore}
							/>
						)}
					</BulkContextMenuProvider>
				</ListDndProvider>
			)}

			<ListPageDialogs actions={actions} folders={data.allFolders} />
			<ListStatusBar
				collection={collection}
				locales={data.locales}
				locale={data.locale}
				onSelectLocale={state.selectLocale}
			/>
		</PageShell>
	);
}
