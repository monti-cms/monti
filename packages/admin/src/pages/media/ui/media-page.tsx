import { Button, Icon, PageHeader, PageShell, Toast } from "@monti-cms/ui";
import { RotateCcw } from "lucide-react";
import { useCallback, useRef } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { LoadMoreItems } from "../../../entities/folder/ui/load-more-items.tsx";
import { MixedBulkBar, MixedBulkContextMenu } from "../../../entities/folder/ui/mixed-bulk-bar.tsx";
import { useMixedSelection } from "../../../entities/folder/ui/use-mixed-selection.ts";
import { MediaLoadError } from "../../../entities/media/ui/media-load-error.tsx";
import { UploadFailureNotice } from "../../../entities/media/ui/upload-failure-notice.tsx";
import {
	StatusBarScope,
	useStatusBarContext,
	useStatusBarFloatingBar,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { useLatestActions } from "../../../shared/lib/use-latest-actions.ts";
import { BulkContextMenuProvider } from "../../../shared/ui/bulk-context-menu.tsx";
import { ReadRefreshNotice } from "../../../shared/ui/read-refresh-notice.tsx";
import { ScopeScroll } from "../../../shared/ui/scope-scroll.tsx";
import { MediaDetailPanel, type OpenEntryTarget } from "./media-detail-panel.tsx";
import { MediaGrid } from "./media-grid.tsx";
import { MediaHeader } from "./media-header.tsx";
import {
	MediaDialogs,
	MediaDropZone,
	MediaEmptyFolderState,
	MediaEmptyState,
	MediaLoadingState,
	MediaNoMatchState,
	MediaNoStorageState,
} from "./media-page-states.tsx";
import { MediaTable } from "./media-table.tsx";
import { useMediaActions } from "./use-media-actions.ts";
import { type MediaSearchState, useMediaData } from "./use-media-data.ts";

export type { MediaSearchState };

export interface MediaPageProps {
	folder?: string;
	file?: string;
	onSearchChange: (next: MediaSearchState, options?: SearchChangeOptions) => void;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}

/** 미디어 라이브러리 화면(`/media?folder&file`). */
export function MediaPage(props: MediaPageProps) {
	return (
		<StatusBarScope>
			<MediaPageBody {...props} />
		</StatusBarScope>
	);
}

function MediaPageBody({ folder, file, onSearchChange, onOpenEntry }: MediaPageProps) {
	const m = useMessages();
	// 콜백이 늘 최신 주소를 보도록 검색값 하나만 ref에 담는다.
	const latestSearchRef = useRef<MediaSearchState>({ folder, file });
	latestSearchRef.current = { folder, file };

	const data = useMediaData({ folder, file, onSearchChange });
	const selection = useMixedSelection({
		scope: data.selectionScope,
		folders: data.folderListing.folders,
		items: data.items,
		transitioning: data.isTransitioning,
	});
	const { selectedIds, selected } = selection;

	const handleSelectFolder = (nextFolderId: string | null) => {
		selection.clear();
		onSearchChange({ folder: nextFolderId ?? undefined, file: latestSearchRef.current.file });
	};

	const handleCloseDetail = useCallback(() => {
		onSearchChange({ folder: latestSearchRef.current.folder, file: undefined });
	}, [onSearchChange]);

	// 휴지통으로 보낸 파일 가운데 열린 파일이 있으면 상세를 닫는다(ADM-MED-16.3).
	const handleFilesTrashed = useCallback(
		(ids: readonly string[]) => {
			const { folder: current, file: open } = latestSearchRef.current;
			if (open && ids.includes(open)) onSearchChange({ folder: current, file: undefined }, { replace: true });
		},
		[onSearchChange],
	);

	const handleOpenFile = useCallback(
		(id: string) => {
			onSearchChange({ folder: latestSearchRef.current.folder, file: id });
		},
		[onSearchChange],
	);

	const actions = useMediaActions({
		currentFolderId: data.currentFolderId,
		onDeselect: selection.deselect,
		onFilesTrashed: handleFilesTrashed,
	});

	// Escape: 다중 선택 해제 → 상세 패널 닫기 순서(ADM-MED-28)
	useEscapeKey(selectedIds.size > 0 || Boolean(file), () => {
		if (selectedIds.size > 0) selection.clear();
		else handleCloseDetail();
	});

	const folderActions = useLatestActions({
		onOpenFolder: (folderId: string) => handleSelectFolder(folderId),
		onOpenParent: handleSelectFolder,
		onRenameFolder: actions.folders.openRename,
		onMoveFolder: (target: Folder) => actions.openMove([target], []),
		onTrashFolder: actions.requestTrashFolder,
	});

	const fileActions = useLatestActions({
		onOpenFile: handleOpenFile,
		onMoveFile: (item: MediaItem) => actions.openMove([], [item]),
		onTrashFile: (item: MediaItem) => actions.requestTrashFile(item.id),
	});

	const ready = data.view !== "loading" && data.view !== "error";
	const emptyState =
		data.view === "noMatch" ? (
			<MediaNoMatchState onClear={data.clearFilters} />
		) : data.view === "emptyFolder" ? (
			<MediaEmptyFolderState />
		) : undefined;

	const loadMore = <LoadMoreItems more={data.more} />;
	const bulkContextMenu =
		selectedIds.size > 1 ? (
			<MixedBulkContextMenu
				count={selectedIds.size}
				pending={actions.pending}
				onBulkMove={() => actions.openMove(selected.folders, selected.items)}
				onBulkTrash={() => void actions.requestBulkTrash(selected.folders, selected.items)}
			/>
		) : undefined;

	// 패널 마운트는 URL 선택(`file`)에 묶어 파일 전환 시 언마운트·깜빡임을 없앤다.
	const sidePanel =
		file && !data.isDetailNotFound ? (
			<MediaDetailPanel
				detail={data.activeDetail}
				usesLoading={data.detailQuery.isPlaceholderData}
				detailError={data.detailQuery.isError && !data.isDetailNotFound && !data.detailStale}
				detailStale={data.detailStale}
				onRetryDetail={() => void data.detailQuery.refetch()}
				pending={actions.pending}
				onClose={handleCloseDetail}
				onRename={actions.handleRenameFile}
				onReplaceFile={actions.handleReplaceFile}
				onTrash={(detail) => actions.requestTrashFile(detail.id)}
				onOpenEntry={onOpenEntry}
			/>
		) : undefined;

	useStatusBarContext({ screen: "media" });
	useStatusBarFloatingBar(selectedIds.size > 0);

	const uploadDisabled = actions.uploadPending || !data.hasStorage;

	if (data.view === "noStorage") {
		return (
			<MediaDropZone disabled onUploadFiles={actions.handleUploadFiles}>
				<PageShell width="full" header={<PageHeader title={m.pages.media} />} flushBottom>
					<MediaNoStorageState />
				</PageShell>
			</MediaDropZone>
		);
	}

	return (
		<>
			<MediaDropZone disabled={uploadDisabled} onUploadFiles={actions.handleUploadFiles}>
				<PageShell
					width="full"
					sidePanel={sidePanel}
					header={
						<MediaHeader
							folders={data.folders}
							currentFolderId={data.currentFolderId}
							breadcrumbs={data.breadcrumbs}
							searchQuery={data.searchQuery}
							count={ready ? data.total : undefined}
							kind={data.kind}
							sort={data.sort}
							order={data.order}
							view={data.viewPrefs.view}
							pending={uploadDisabled}
							onSelectFolder={handleSelectFolder}
							onSearchSubmit={data.submitSearch}
							onSelectKind={data.selectKind}
							onSelectSort={data.selectSort}
							onSelectView={data.selectView}
							onUploadFiles={actions.handleUploadFiles}
						/>
					}
					flushBottom
					floatingBar={
						selectedIds.size > 0 ? (
							<MixedBulkBar
								count={selectedIds.size}
								pending={actions.pending}
								onClear={selection.clear}
								onBulkMove={() => actions.openMove(selected.folders, selected.items)}
								onBulkTrash={() => void actions.requestBulkTrash(selected.folders, selected.items)}
							/>
						) : undefined
					}
					toast={
						actions.notice ? (
							<Toast>
								<span>{actions.notice.message}</span>
								{actions.notice.undo && actions.notice.undo.length > 0 ? (
									<Button variant="quiet" size="sm" onClick={actions.handleUndoTrash}>
										<Icon icon={RotateCcw} size="sm" />
										{m.list.undo}
									</Button>
								) : null}
							</Toast>
						) : actions.uploadFailure ? (
							<div className="w-full max-w-120">
								<UploadFailureNotice report={actions.uploadFailure} onDismiss={actions.dismissUploadFailure} />
							</div>
						) : undefined
					}
				>
					{ready ? <ScopeScroll scope={data.selectionScope} /> : null}
					{ready ? <ReadRefreshNotice state={data.readState} /> : null}
					{data.view === "loading" ? (
						<MediaLoadingState />
					) : data.view === "error" ? (
						<MediaLoadError onRetry={data.refetchAll} />
					) : data.view === "empty" ? (
						<MediaEmptyState onUploadFiles={actions.handleUploadFiles} onCreateFolder={actions.openCreateFolder} />
					) : (
						<BulkContextMenuProvider menu={bulkContextMenu}>
							{data.viewPrefs.view === "list" ? (
								<MediaTable
									currentFolderId={data.currentFolderId}
									folderListing={data.folderListing}
									items={data.items}
									activeFileId={file}
									selectedIds={selectedIds}
									kind={data.kind}
									sort={data.sort}
									order={data.order}
									columnWidths={data.viewPrefs.columnWidths}
									pending={actions.pending}
									transitioning={data.isTransitioning}
									emptyState={emptyState}
									loadMore={loadMore}
									folderActions={folderActions}
									fileActions={fileActions}
									onCreateFolder={actions.openCreateFolder}
									onSelectKind={data.selectKind}
									onSelectSort={data.selectSort}
									onResizeColumns={data.resizeColumns}
									onResetColumnWidths={data.resetColumnWidths}
									onToggleSelect={selection.toggle}
								/>
							) : (
								<MediaGrid
									currentFolderId={data.currentFolderId}
									folderListing={data.folderListing}
									items={data.items}
									activeFileId={file}
									selectedIds={selectedIds}
									pending={actions.pending}
									transitioning={data.isTransitioning}
									emptyState={emptyState}
									loadMore={loadMore}
									folderActions={folderActions}
									fileActions={fileActions}
									onCreateFolder={actions.openCreateFolder}
									onToggleSelect={selection.toggle}
								/>
							)}
						</BulkContextMenuProvider>
					)}
				</PageShell>
			</MediaDropZone>

			<MediaDialogs
				folders={data.folders}
				pending={actions.pending}
				folderActions={actions.folders}
				moving={actions.moving}
				trashConfirm={actions.trashConfirm}
				onCloseMoveDialog={actions.closeMoveDialog}
				onSelectMoveFolder={actions.handleMoveSelect}
				onCloseTrashConfirm={actions.closeTrashConfirm}
				onConfirmTrash={actions.confirmTrash}
			/>
		</>
	);
}
