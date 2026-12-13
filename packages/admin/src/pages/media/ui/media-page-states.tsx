import {
	Banner,
	Button,
	ConfirmDialog,
	ContextMenu,
	ContextMenuItem,
	EmptyState,
	Icon,
	MontiActor,
} from "@monti-cms/ui";
import { FolderPlus, Upload } from "lucide-react";
import { useRef } from "react";
import type { Folder } from "../../../data/types.ts";
import { FolderDialog, type FolderDialogState, MoveFolderDialog } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { MediaTrashConfirmState } from "./use-media-trash.ts";

/** 미디어 목록 초기 로딩 상태. */
export function MediaLoadingState() {
	const m = useMessages();
	return (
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
	);
}

/** 미디어 목록 조회 실패 배너와 다시 시도 버튼. */
export function MediaErrorState({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<Banner tone="error">
			<div className="flex items-center justify-between gap-3">
				<span>{m.media.loadErrorTitle}</span>
				<Button variant="secondary" size="sm" onClick={onRetry}>
					{m.list.retry}
				</Button>
			</div>
		</Banner>
	);
}

/** 빈 미디어 라이브러리 상태(우클릭 `새 폴더` 및 `올리기` 버튼 지원). */
export function MediaEmptyState({
	onUploadFiles,
	onCreateFolder,
}: {
	onUploadFiles: (files: readonly File[]) => void;
	onCreateFolder: () => void;
}) {
	const m = useMessages();
	const emptyUploadRef = useRef<HTMLInputElement>(null);
	return (
		<ContextMenu
			trigger={
				<div data-slot="media-empty-canvas" className="flex flex-1 items-center justify-center py-12">
					<input
						ref={emptyUploadRef}
						type="file"
						multiple
						tabIndex={-1}
						aria-hidden="true"
						className="sr-only"
						onChange={(event) => {
							const list = event.target.files;
							if (list && list.length > 0) onUploadFiles(Array.from(list));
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
			}
		>
			<ContextMenuItem onClick={onCreateFolder}>
				<Icon icon={FolderPlus} size="sm" />
				<span>{m.media.newFolder}</span>
			</ContextMenuItem>
		</ContextMenu>
	);
}

/** 검색 · 종류 필터 결과 없음 상태. */
export function MediaNoMatchState({ onClear }: { onClear: () => void }) {
	const m = useMessages();
	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<EmptyState
				illustration={<MontiActor pose="melted" size="xl" />}
				ground={false}
				title={m.media.noMatch.title}
				description={m.media.noMatch.description}
				action={
					<Button variant="secondary" size="md" onClick={onClear}>
						{m.media.noMatch.clear}
					</Button>
				}
			/>
		</div>
	);
}

/** 미디어 화면 대화상자 묶음(폴더 생성·이름 변경 / 이동 / 휴지통 확인). */
export function MediaDialogs({
	folders,
	pending,
	folderDialog,
	folderError,
	moveTarget,
	disabledMoveFolderIds,
	trashConfirm,
	onCloseFolderDialog,
	onSubmitFolder,
	onCloseMoveDialog,
	onSelectMoveFolder,
	onCloseTrashConfirm,
	onConfirmTrash,
}: {
	folders: readonly Folder[];
	pending: boolean;
	folderDialog: FolderDialogState | null;
	folderError: string | null;
	moveTarget: { kind: "folder" | "file"; id: string; folderId: string | null } | null;
	disabledMoveFolderIds?: ReadonlySet<string>;
	trashConfirm: MediaTrashConfirmState | null;
	onCloseFolderDialog: () => void;
	onSubmitFolder: (name: string) => void;
	onCloseMoveDialog: () => void;
	onSelectMoveFolder: (folderId: string | null) => void;
	onCloseTrashConfirm: () => void;
	onConfirmTrash: () => void;
}) {
	const m = useMessages();
	return (
		<>
			<FolderDialog
				state={folderDialog}
				pending={pending}
				serverError={folderError}
				onClose={onCloseFolderDialog}
				onSubmit={onSubmitFolder}
			/>
			<MoveFolderDialog
				open={moveTarget !== null}
				folders={folders}
				currentFolderId={moveTarget?.folderId ?? null}
				disabledFolderIds={disabledMoveFolderIds}
				pending={pending}
				onClose={onCloseMoveDialog}
				onSelect={onSelectMoveFolder}
			/>
			<ConfirmDialog
				open={trashConfirm !== null}
				onOpenChange={(open) => {
					if (!open) onCloseTrashConfirm();
				}}
				title={trashConfirm?.kind === "folder" ? m.list.trashFolderTitle : m.media.deleteUsedTitle}
				description={
					trashConfirm?.kind === "folder" ? m.list.trashFolderNote : m.media.deleteUsedNote(trashConfirm?.useCount ?? 1)
				}
				confirmLabel={m.list.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmTrash}
			/>
		</>
	);
}
