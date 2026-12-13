import { Banner, Button, ConfirmDialog, EmptyState, Icon, MontiActor, PageShell, Toast } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Upload } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { descendantFolderIds, folderPath } from "../../../entities/folder/model/tree.ts";
import { FolderDialog, MoveFolderDialog } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import {
	buildMediaListInput,
	clampMediaPage,
	type MediaKind,
	type MediaOrder,
	type MediaPageSize,
	type MediaSort,
	type MediaViewMode,
} from "../model/media-model.ts";
import { MediaDetailPanel, type OpenEntryTarget } from "./media-detail-panel.tsx";
import { MediaBulkBar, MediaFooterBar } from "./media-footer-bar.tsx";
import { MediaGrid } from "./media-grid.tsx";
import { MediaHeader } from "./media-header.tsx";
import { MediaTable } from "./media-table.tsx";
import { useMediaActions } from "./use-media-actions.ts";

export interface MediaSearchState {
	folder?: string;
	file?: string;
}

export interface MediaPageProps {
	folder?: string;
	file?: string;
	sidebarToggle?: ReactNode;
	aiLauncher?: ReactNode;
	uploadTransport?: UploadTransport;
	onSearchChange: (next: MediaSearchState) => void;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}

/** 미디어 라이브러리 화면(`#/media?folder&file`). */
export function MediaPage({
	folder,
	file,
	sidebarToggle,
	aiLauncher,
	uploadTransport,
	onSearchChange,
	onOpenEntry,
}: MediaPageProps) {
	const client = useAdminClient();
	const m = useMessages();
	const [viewPrefs, setViewPrefs] = usePref("mediaView");
	const [searchQuery, setSearchQuery] = useState("");
	const [kind, setKind] = useState<MediaKind | "all">("all");
	const [sort, setSort] = useState<MediaSort>("created_at");
	const [order, setOrder] = useState<MediaOrder>("desc");
	const [page, setPage] = useState(1);
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const emptyUploadRef = useRef<HTMLInputElement>(null);

	const currentFolderId = folder ?? null;
	const foldersQuery = useQuery(folderQueries.list(client, "media"));
	const folders = foldersQuery.data ?? [];

	const listInput = useMemo(
		() =>
			buildMediaListInput({
				folderId: currentFolderId,
				search: searchQuery,
				kind,
				sort,
				order,
				page,
				pageSize: viewPrefs.pageSize,
			}),
		[currentFolderId, kind, order, page, searchQuery, sort, viewPrefs.pageSize],
	);
	const mediaQuery = useQuery(mediaQueries.list(client, listInput));
	const detailQuery = useQuery({
		...mediaQueries.detail(client, file ?? ""),
		enabled: Boolean(file),
		retry: false,
	});

	// 존재하지 않는 폴더 주소 진입 시 루트로 복구(ADM-MED-21)
	useEffect(() => {
		if (!folder || !foldersQuery.isSuccess) return;
		if (!folders.some((item) => item.id === folder)) {
			onSearchChange({ folder: undefined, file });
		}
	}, [file, folder, folders, foldersQuery.isSuccess, onSearchChange]);

	// 존재하지 않는 파일 주소 진입 시 상세 패널 닫기(ADM-MED-22)
	useEffect(() => {
		if (!file || !detailQuery.isError) return;
		if (detailQuery.error instanceof AdminClientError && detailQuery.error.code === "NOT_FOUND") {
			onSearchChange({ folder, file: undefined });
		}
	}, [detailQuery.error, detailQuery.isError, file, folder, onSearchChange]);

	// 폴더 전환 시 선택 및 페이지 초기화(ADM-MED-27)
	const prevFolderRef = useRef(folder);
	useEffect(() => {
		if (prevFolderRef.current === folder) return;
		prevFolderRef.current = folder;
		setSelectedIds(new Set());
		setPage(1);
	}, [folder]);

	const handleSelectFolder = useCallback(
		(nextFolderId: string | null) => {
			setSelectedIds(new Set());
			setPage(1);
			onSearchChange({ folder: nextFolderId ?? undefined, file });
		},
		[file, onSearchChange],
	);

	const handleCloseDetail = useCallback(() => {
		onSearchChange({ folder, file: undefined });
	}, [folder, onSearchChange]);

	const handleOpenFile = useCallback(
		(id: string) => {
			onSearchChange({ folder, file: id });
		},
		[folder, onSearchChange],
	);

	const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

	const actions = useMediaActions({
		currentFolderId,
		activeFileId: file,
		uploadTransport,
		onClearSelection: clearSelection,
		onCloseDetail: handleCloseDetail,
		onExitTrashedFolder: (trashedId) => {
			if (folder === trashedId) onSearchChange({ folder: undefined, file });
		},
	});

	// Escape: 다중 선택 해제 → 상세 패널 닫기 순서(ADM-MED-28)
	useEffect(() => {
		const onKeyDown = (event: globalThis.KeyboardEvent) => {
			if (event.key !== "Escape") return;
			if (actions.folderDialog || actions.moveTarget || actions.trashConfirm) return;
			if (selectedIds.size > 0) {
				setSelectedIds(new Set());
				return;
			}
			if (file) handleCloseDetail();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [actions.folderDialog, actions.moveTarget, actions.trashConfirm, file, handleCloseDetail, selectedIds.size]);

	const breadcrumbs = useMemo(() => folderPath(folders, folder), [folders, folder]);
	const parentFolderId = breadcrumbs.length >= 2 ? (breadcrumbs.at(-2)?.id ?? null) : null;
	const directFolders = useMemo(
		() => folders.filter((item) => item.parent_id === currentFolderId),
		[currentFolderId, folders],
	);

	const items = mediaQuery.data?.items ?? [];
	const total = mediaQuery.data?.total ?? 0;
	const paging = clampMediaPage(total, page, viewPrefs.pageSize);
	const hasFilters = searchQuery.trim().length > 0 || kind !== "all";
	const showFolderShelf = paging.page === 1 && !hasFilters;
	const visibleFolders = showFolderShelf ? directFolders : [];
	const isInitialLoading = mediaQuery.isPending && !mediaQuery.data;
	const isCompletelyEmpty =
		!isInitialLoading &&
		!mediaQuery.isError &&
		!hasFilters &&
		items.length === 0 &&
		visibleFolders.length === 0 &&
		!folder;
	const isNoMatch = !isInitialLoading && !mediaQuery.isError && hasFilters && items.length === 0;

	const disabledMoveFolderIds = useMemo(() => {
		if (actions.moveTarget?.kind === "folder") {
			return descendantFolderIds(folders, actions.moveTarget.id);
		}
		return undefined;
	}, [actions.moveTarget, folders]);

	const handleToggleSelect = (id: string, checked: boolean) => {
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (checked) next.add(id);
			else next.delete(id);
			return next;
		});
	};

	const handleToggleSelectAll = (checked: boolean) => {
		setSelectedIds(checked ? new Set(items.map((item) => item.id)) : new Set());
	};

	const handleClearFilters = () => {
		setSearchQuery("");
		setKind("all");
		setPage(1);
	};

	const folderActions = {
		onOpenFolder: handleSelectFolder,
		onRenameFolder: actions.openRenameFolder,
		onMoveFolder: actions.openMoveFolder,
		onTrashFolder: actions.requestTrashFolder,
	};

	const sidePanel =
		file && detailQuery.data ? (
			<MediaDetailPanel
				detail={detailQuery.data}
				folders={folders}
				pending={actions.pending}
				onClose={handleCloseDetail}
				onRename={actions.handleRenameFile}
				onMoveFolder={actions.handleMoveFile}
				onReplaceFile={actions.handleReplaceFile}
				onTrash={(detail) => actions.requestTrashFile(detail.id, detail)}
				onOpenEntry={onOpenEntry}
			/>
		) : undefined;

	return (
		<>
			<PageShell
				width="full"
				bottomBar={aiLauncher}
				sidePanel={sidePanel}
				header={
					<MediaHeader
						folders={folders}
						currentFolderId={currentFolderId}
						breadcrumbs={breadcrumbs}
						searchQuery={searchQuery}
						kind={kind}
						sort={sort}
						order={order}
						view={viewPrefs.view}
						pending={actions.pending}
						sidebarToggle={sidebarToggle}
						onSelectFolder={handleSelectFolder}
						onSearchSubmit={(next) => {
							setSearchQuery(next);
							setPage(1);
						}}
						onSelectKind={(next) => {
							setKind(next);
							setPage(1);
						}}
						onSelectSort={(nextSort, nextOrder) => {
							setSort(nextSort);
							setOrder(nextOrder);
							setPage(1);
						}}
						onSelectView={(nextView: MediaViewMode) => setViewPrefs({ ...viewPrefs, view: nextView })}
						onUploadFiles={actions.handleUploadFiles}
					/>
				}
				footer={
					!isInitialLoading && !mediaQuery.isError && total > 0 ? (
						<MediaFooterBar
							from={paging.from}
							to={paging.to}
							total={total}
							page={paging.page}
							totalPages={paging.totalPages}
							pageSize={viewPrefs.pageSize}
							onPageChange={setPage}
							onPageSizeChange={(nextSize: MediaPageSize) => {
								setViewPrefs({ ...viewPrefs, pageSize: nextSize });
								setPage(1);
							}}
						/>
					) : undefined
				}
				floatingBar={
					selectedIds.size > 0 ? (
						<MediaBulkBar
							count={selectedIds.size}
							pending={actions.pending}
							folders={folders}
							selectedIds={[...selectedIds]}
							onClear={clearSelection}
							onBulkMove={actions.handleBulkMove}
							onBulkTrash={actions.requestBulkTrash}
						/>
					) : undefined
				}
				toast={
					actions.toast ? (
						<Toast>
							<span>{actions.toast.message}</span>
							{actions.toast.undoIds && actions.toast.undoIds.length > 0 ? (
								<Button variant="quiet" size="sm" onClick={actions.handleUndoTrash}>
									<Icon icon={RotateCcw} size="sm" />
									{m.list.undo}
								</Button>
							) : null}
						</Toast>
					) : undefined
				}
			>
				{isInitialLoading ? (
					<output
						data-slot="media-loading"
						aria-live="polite"
						className="flex flex-1 flex-col gap-4 py-8 text-muted text-type-menu"
					>
						<span>{m.list.loading}</span>
						<div className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-4">
							{["s1", "s2", "s3", "s4"].map((key) => (
								<div key={key} className="h-32 animate-pulse rounded-xl bg-fill" />
							))}
						</div>
					</output>
				) : mediaQuery.isError ? (
					<Banner tone="error">
						<div className="flex items-center justify-between gap-3">
							<span>{m.media.loadErrorTitle}</span>
							<Button variant="secondary" size="sm" onClick={() => mediaQuery.refetch()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				) : isCompletelyEmpty ? (
					<div className="flex flex-1 items-center justify-center py-12">
						<input
							ref={emptyUploadRef}
							type="file"
							multiple
							tabIndex={-1}
							aria-hidden="true"
							className="sr-only"
							onChange={(event) => {
								const list = event.target.files;
								if (list && list.length > 0) actions.handleUploadFiles(Array.from(list));
								event.target.value = "";
							}}
						/>
						<EmptyState
							illustration={<MontiActor pose="melted" size="xl" />}
							ground={false}
							title={m.media.empty.title}
							description={m.media.empty.description}
							action={
								<Button variant="primary" size="md" onClick={() => emptyUploadRef.current?.click()}>
									<Icon icon={Upload} size="sm" />
									{m.media.upload}
								</Button>
							}
						/>
					</div>
				) : isNoMatch ? (
					<div className="flex flex-1 items-center justify-center py-12">
						<EmptyState
							illustration={<MontiActor pose="melted" size="xl" />}
							ground={false}
							title={m.media.noMatch.title}
							description={m.media.noMatch.description}
							action={
								<Button variant="secondary" size="md" onClick={handleClearFilters}>
									{m.media.noMatch.clear}
								</Button>
							}
						/>
					</div>
				) : viewPrefs.view === "list" ? (
					<MediaTable
						inSubfolder={showFolderShelf && Boolean(folder)}
						parentFolderId={parentFolderId}
						folders={visibleFolders}
						items={items}
						activeFileId={file}
						selectedIds={selectedIds}
						folderActions={folderActions}
						onCreateFolder={actions.openCreateFolder}
						onOpenFile={handleOpenFile}
						onToggleSelect={handleToggleSelect}
						onToggleSelectAll={handleToggleSelectAll}
						onMoveFile={(item) => actions.openMoveFile(item.id, item.folder_id)}
						onTrashFile={(item) => actions.requestTrashFile(item.id)}
					/>
				) : (
					<MediaGrid
						inSubfolder={showFolderShelf && Boolean(folder)}
						parentFolderId={parentFolderId}
						folders={visibleFolders}
						items={items}
						activeFileId={file}
						selectedIds={selectedIds}
						showDropTile={!hasFilters}
						folderActions={folderActions}
						onCreateFolder={actions.openCreateFolder}
						onOpenFile={handleOpenFile}
						onToggleSelect={handleToggleSelect}
						onMoveFile={(item) => actions.openMoveFile(item.id, item.folder_id)}
						onTrashFile={(item) => actions.requestTrashFile(item.id)}
						onUploadFiles={actions.handleUploadFiles}
					/>
				)}
			</PageShell>

			<FolderDialog
				state={actions.folderDialog}
				pending={actions.pending}
				serverError={actions.folderError}
				onClose={actions.closeFolderDialog}
				onSubmit={actions.handleFolderSubmit}
			/>

			<MoveFolderDialog
				open={actions.moveTarget !== null}
				folders={folders}
				currentFolderId={actions.moveTarget?.folderId ?? null}
				disabledFolderIds={disabledMoveFolderIds}
				pending={actions.pending}
				onClose={actions.closeMoveDialog}
				onSelect={actions.handleMoveSelect}
			/>

			<ConfirmDialog
				open={actions.trashConfirm !== null}
				onOpenChange={(open) => {
					if (!open) actions.closeTrashConfirm();
				}}
				title={actions.trashConfirm?.kind === "folder" ? m.list.trashFolderTitle : m.media.deleteUsedTitle}
				description={
					actions.trashConfirm?.kind === "folder"
						? m.list.trashFolderNote
						: m.media.deleteUsedNote(actions.trashConfirm?.useCount ?? 1)
				}
				confirmLabel={m.list.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={actions.confirmTrash}
			/>
		</>
	);
}
