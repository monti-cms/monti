import { Button, Icon, PageShell, StatusBar, Toast } from "@monti-cms/ui";
import { RotateCcw } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useRef } from "react";
import { FOLDER_LIMIT } from "../../../entities/folder/model/shelf.ts";
import { descendantFolderIds } from "../../../entities/folder/model/tree.ts";
import { useFolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { MediaLoadError } from "../../../entities/media/ui/media-load-error.tsx";
import { MediaPager } from "../../../entities/media/ui/media-pager.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { useScopedSelection } from "../../../shared/lib/use-scoped-selection.ts";
import { MediaBulkBar } from "./media-bars.tsx";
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
} from "./media-page-states.tsx";
import { MediaTable } from "./media-table.tsx";
import { useMediaActions } from "./use-media-actions.ts";
import { type MediaSearchState, useMediaData } from "./use-media-data.ts";

export type { MediaSearchState };

export interface MediaPageProps {
	folder?: string;
	file?: string;
	aiLauncher?: ReactNode;
	uploadTransport?: UploadTransport;
	onSearchChange: (next: MediaSearchState, options?: SearchChangeOptions) => void;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}

/** 미디어 라이브러리 화면(`#/media?folder&file`). */
export function MediaPage({ folder, file, aiLauncher, uploadTransport, onSearchChange, onOpenEntry }: MediaPageProps) {
	const m = useMessages();
	// 콜백이 늘 최신 주소를 보도록 검색값 하나만 ref에 담는다.
	const latestSearchRef = useRef<MediaSearchState>({ folder, file });
	latestSearchRef.current = { folder, file };

	const data = useMediaData({ folder, file, onSearchChange });
	const visibleIds = useMemo(() => data.items.map((item) => item.id), [data.items]);
	const { selectedIds: effectiveSelectedIds, setSelectedIds } = useScopedSelection(
		data.selectionScope,
		visibleIds,
		data.isTransitioning,
	);
	const clearSelection = useCallback(() => setSelectedIds(new Set()), [setSelectedIds]);

	const handleSelectFolder = useCallback(
		(nextFolderId: string | null) => {
			setSelectedIds(new Set());
			data.setPage(1);
			onSearchChange({ folder: nextFolderId ?? undefined, file: latestSearchRef.current.file });
		},
		[data.setPage, onSearchChange, setSelectedIds],
	);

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
		uploadTransport,
		onClearSelection: clearSelection,
		onSetSelectedIds: (ids) => setSelectedIds(new Set(ids)),
		onFilesTrashed: handleFilesTrashed,
	});

	// Escape: 다중 선택 해제 → 상세 패널 닫기 순서(ADM-MED-28)
	useEscapeKey(effectiveSelectedIds.size > 0 || Boolean(file), () => {
		if (effectiveSelectedIds.size > 0) clearSelection();
		else handleCloseDetail();
	});

	const disabledMoveFolderIds = useMemo(
		() =>
			actions.moveTarget?.kind === "folder" ? descendantFolderIds(data.folders, actions.moveTarget.id) : undefined,
		[actions.moveTarget, data.folders],
	);

	const handleToggleSelect = (id: string, checked: boolean) => {
		if (data.isTransitioning) return;
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (checked) next.add(id);
			else next.delete(id);
			return next;
		});
	};

	const folderActions = {
		onOpenFolder: (folderId: string) => handleSelectFolder(folderId),
		onOpenParent: handleSelectFolder,
		onRenameFolder: actions.folders.openRename,
		onMoveFolder: actions.openMoveFolder,
		onTrashFolder: actions.requestTrashFolder,
	};

	const fileActions = {
		onOpenFile: handleOpenFile,
		onMoveFile: (item: (typeof data.items)[number]) => actions.openMoveFile(item.id, item.folder_id),
		onTrashFile: (item: (typeof data.items)[number]) => actions.requestTrashFile(item.id),
	};

	const folderListing = useFolderListing({
		scopeId: data.currentFolderId,
		inSubfolder: data.showFolderShelf && Boolean(folder),
		parentFolderId: data.parentFolderId,
		children: data.visibleFolders,
		limit: data.viewPrefs.view === "list" ? FOLDER_LIMIT.table : FOLDER_LIMIT.shelf,
		keepId: actions.folders.keepId,
	});
	const ready = data.view !== "loading" && data.view !== "error";
	const emptyState =
		data.view === "noMatch" ? (
			<MediaNoMatchState onClear={data.clearFilters} />
		) : data.view === "emptyFolder" ? (
			<MediaEmptyFolderState />
		) : undefined;

	// 패널 마운트는 URL 선택(`file`)에 묶어 파일 전환 시 언마운트·깜빡임을 없앤다.
	const sidePanel =
		file && !data.isDetailNotFound ? (
			<MediaDetailPanel
				detail={data.activeDetail}
				usesLoading={data.detailQuery.isPlaceholderData}
				detailError={data.detailQuery.isError && !data.isDetailNotFound}
				onRetryDetail={() => void data.detailQuery.refetch()}
				pending={actions.pending}
				onClose={handleCloseDetail}
				onRename={actions.handleRenameFile}
				onReplaceFile={actions.handleReplaceFile}
				onTrash={(detail) => actions.requestTrashFile(detail.id)}
				onOpenEntry={onOpenEntry}
			/>
		) : undefined;

	return (
		<>
			<MediaDropZone disabled={actions.uploadPending} onUploadFiles={actions.handleUploadFiles}>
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
							pending={actions.uploadPending}
							onSelectFolder={handleSelectFolder}
							onSearchSubmit={data.submitSearch}
							onSelectKind={data.selectKind}
							onSelectSort={data.selectSort}
							onSelectView={data.selectView}
							onUploadFiles={actions.handleUploadFiles}
						/>
					}
					statusBar={
						<StatusBar
							start={
								ready ? (
									<MediaPager
										page={data.paging.page}
										totalPages={data.paging.totalPages}
										pageSize={data.viewPrefs.pageSize}
										onPageChange={data.setPage}
										onPageSizeChange={data.selectPageSize}
									/>
								) : undefined
							}
							assistant={aiLauncher}
						/>
					}
					floatingBar={
						effectiveSelectedIds.size > 0 ? (
							<MediaBulkBar
								count={effectiveSelectedIds.size}
								pending={actions.pending}
								folders={data.folders}
								selectedIds={[...effectiveSelectedIds]}
								onClear={clearSelection}
								onBulkMove={actions.handleBulkMove}
								onBulkTrash={actions.requestBulkTrash}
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
						) : undefined
					}
				>
					{data.view === "loading" ? (
						<MediaLoadingState />
					) : data.view === "error" ? (
						<MediaLoadError onRetry={data.refetchAll} />
					) : data.view === "empty" ? (
						<MediaEmptyState onUploadFiles={actions.handleUploadFiles} onCreateFolder={actions.openCreateFolder} />
					) : data.viewPrefs.view === "list" ? (
						<MediaTable
							currentFolderId={data.currentFolderId}
							folderListing={folderListing}
							items={data.items}
							activeFileId={file}
							selectedIds={effectiveSelectedIds}
							kind={data.kind}
							sort={data.sort}
							order={data.order}
							columnWidths={data.viewPrefs.columnWidths}
							pending={actions.pending}
							transitioning={data.isTransitioning}
							emptyState={emptyState}
							folderActions={folderActions}
							fileActions={fileActions}
							onCreateFolder={actions.openCreateFolder}
							onSelectKind={data.selectKind}
							onSelectSort={data.selectSort}
							onResizeColumns={data.resizeColumns}
							onResetColumnWidths={data.resetColumnWidths}
							onToggleSelect={handleToggleSelect}
							onToggleSelectAll={(checked) => {
								if (data.isTransitioning) return;
								setSelectedIds(checked ? new Set(data.items.map((item) => item.id)) : new Set());
							}}
						/>
					) : (
						<MediaGrid
							currentFolderId={data.currentFolderId}
							folderListing={folderListing}
							items={data.items}
							activeFileId={file}
							selectedIds={effectiveSelectedIds}
							pending={actions.pending}
							transitioning={data.isTransitioning}
							emptyState={emptyState}
							folderActions={folderActions}
							fileActions={fileActions}
							onCreateFolder={actions.openCreateFolder}
							onToggleSelect={handleToggleSelect}
						/>
					)}
				</PageShell>
			</MediaDropZone>

			<MediaDialogs
				folders={data.folders}
				pending={actions.pending}
				folderActions={actions.folders}
				moveTarget={actions.moveTarget}
				disabledMoveFolderIds={disabledMoveFolderIds}
				trashConfirm={actions.trashConfirm}
				onCloseMoveDialog={actions.closeMoveDialog}
				onSelectMoveFolder={actions.handleMoveSelect}
				onCloseTrashConfirm={actions.closeTrashConfirm}
				onConfirmTrash={actions.confirmTrash}
			/>
		</>
	);
}
