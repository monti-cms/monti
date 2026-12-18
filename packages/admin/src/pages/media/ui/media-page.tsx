import { Button, Icon, PageShell, StatusBar, Toast } from "@monti-cms/ui";
import { RotateCcw } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FOLDER_LIMIT } from "../../../entities/folder/model/shelf.ts";
import { descendantFolderIds } from "../../../entities/folder/model/tree.ts";
import { useFolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { MediaLoadError } from "../../../entities/media/ui/media-load-error.tsx";
import { MediaPager } from "../../../entities/media/ui/media-pager.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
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
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

	const folderRef = useRef(folder);
	folderRef.current = folder;
	const fileRef = useRef(file);
	fileRef.current = file;

	const data = useMediaData({ folder, file, onSearchChange, onResetSelection: clearSelection });

	const handleSelectFolder = useCallback(
		(nextFolderId: string | null) => {
			setSelectedIds(new Set());
			data.setPage(1);
			onSearchChange({ folder: nextFolderId ?? undefined, file: fileRef.current });
		},
		[data.setPage, onSearchChange],
	);

	const handleCloseDetail = useCallback(() => {
		onSearchChange({ folder: folderRef.current, file: undefined });
	}, [onSearchChange]);

	const handleCloseDetailAfterTrash = useCallback(() => {
		onSearchChange({ folder: folderRef.current, file: undefined }, { replace: true });
	}, [onSearchChange]);

	const handleOpenFile = useCallback(
		(id: string) => {
			onSearchChange({ folder: folderRef.current, file: id });
		},
		[onSearchChange],
	);

	const actions = useMediaActions({
		currentFolderId: data.currentFolderId,
		activeFileId: file,
		uploadTransport,
		onClearSelection: clearSelection,
		onSetSelectedIds: (ids) => setSelectedIds(new Set(ids)),
		onCloseDetailAfterTrash: handleCloseDetailAfterTrash,
		onExitTrashedFolder: (trashedId) => {
			if (folderRef.current === trashedId) {
				onSearchChange({ folder: undefined, file: fileRef.current }, { replace: true });
			}
		},
	});

	const effectiveSelectedIds = useMemo(() => {
		if (selectedIds.size === 0 || data.isTransitioning) return new Set<string>();
		const visible = new Set(data.items.map((item) => item.id));
		const next = new Set<string>();
		for (const id of selectedIds) {
			if (visible.has(id)) next.add(id);
		}
		return next;
	}, [data.isTransitioning, data.items, selectedIds]);

	// Escape: 다중 선택 해제 → 상세 패널 닫기 순서(ADM-MED-28)
	useEffect(() => {
		const onKeyDown = (event: globalThis.KeyboardEvent) => {
			if (event.isComposing || event.keyCode === 229 || event.key !== "Escape") return;
			if (actions.folderDialog || actions.moveTarget || actions.trashConfirm) return;
			if (effectiveSelectedIds.size > 0) {
				setSelectedIds(new Set());
				return;
			}
			if (file) handleCloseDetail();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [
		actions.folderDialog,
		actions.moveTarget,
		actions.trashConfirm,
		effectiveSelectedIds.size,
		file,
		handleCloseDetail,
	]);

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
		onRenameFolder: actions.openRenameFolder,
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
		keepId: actions.savedFolderId,
	});
	const emptyState = data.isNoMatch ? (
		<MediaNoMatchState onClear={data.clearFilters} />
	) : data.isEmptyFolder ? (
		<MediaEmptyFolderState />
	) : undefined;

	// 패널 마운트는 URL 선택(`file`)에 묶어 파일 전환 시 언마운트·깜빡임을 없앤다.
	const sidePanel =
		file && !data.isDetailNotFound ? (
			<MediaDetailPanel
				detail={data.activeDetail}
				usesLoading={!data.activeDetailLoaded}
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
							count={data.isInitialLoading || data.isError ? undefined : data.total}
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
								!data.isInitialLoading && !data.isError ? (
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
					{data.isInitialLoading ? (
						<MediaLoadingState />
					) : data.isError ? (
						<MediaLoadError onRetry={data.refetchAll} />
					) : data.isCompletelyEmpty ? (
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
				folderDialog={actions.folderDialog}
				folderError={actions.folderError}
				moveTarget={actions.moveTarget}
				disabledMoveFolderIds={disabledMoveFolderIds}
				trashConfirm={actions.trashConfirm}
				onCloseFolderDialog={actions.closeFolderDialog}
				onSubmitFolder={actions.handleFolderSubmit}
				onCloseMoveDialog={actions.closeMoveDialog}
				onSelectMoveFolder={actions.handleMoveSelect}
				onCloseTrashConfirm={actions.closeTrashConfirm}
				onConfirmTrash={actions.confirmTrash}
			/>
		</>
	);
}
