import { Button, ContextMenu, EmptyState, FileDropOverlay, Icon, PageCanvas, Skeleton } from "@monti-cms/ui";
import { Upload } from "lucide-react";
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import type { MoveRequest } from "../../../entities/folder/model/mixed-selection.ts";
import { FolderDialog, MoveFolderDialog } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { FolderTrashConfirm } from "../../../entities/folder/ui/folder-trash-confirm.tsx";
import type { FolderActions } from "../../../entities/folder/ui/use-folder-actions.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { MediaCanvasMenuItems } from "./media-menus.tsx";
import type { MediaTrashConfirmState } from "./use-media-trash.ts";

/** 미디어 목록 초기 로딩 상태. */
export function MediaLoadingState() {
	const m = useMessages();
	return (
		<output
			data-slot="media-loading"
			aria-live="polite"
			className="flex flex-1 animate-delayed-reveal flex-col gap-4 py-8 text-ink-soft text-type-menu"
		>
			<span>{m.list.loading}</span>
			<div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-4">
				{["s1", "s2", "s3", "s4"].map((key) => (
					<div key={key} className="h-36">
						<Skeleton corner="block" motion="pulse" />
					</div>
				))}
			</div>
		</output>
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
				<PageCanvas>
					<div data-slot="media-empty-canvas" className="flex flex-1 items-center justify-center py-12">
						<input
							ref={emptyUploadRef}
							type="file"
							name="files"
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
				</PageCanvas>
			}
		>
			<MediaCanvasMenuItems onCreateFolder={onCreateFolder} />
		</ContextMenu>
	);
}

/** 검색 · 종류 필터 결과 없음 상태. */
export function MediaNoMatchState({ onClear }: { onClear: () => void }) {
	const m = useMessages();
	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<EmptyState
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

/** 하위 폴더 안에 파일도 폴더도 없을 때. 상위 폴더로는 그대로 두고 제목만 보인다. */
export function MediaEmptyFolderState() {
	const m = useMessages();
	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<EmptyState title={m.media.empty.title} />
		</div>
	);
}

/** 파일 저장소를 설정하지 않은 사이트. 파일을 올릴 수도, 읽을 수도 없다. */
export function MediaNoStorageState() {
	const m = useMessages();
	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<EmptyState title={m.media.noStorage.title} description={m.media.noStorage.description} />
		</div>
	);
}

/** 파일 드래그 진입 시에만 캔버스 전체에 점선 드롭 오버레이를 띄우는 업로드 영역. */
export function MediaDropZone({
	disabled = false,
	onUploadFiles,
	children,
}: {
	disabled?: boolean;
	onUploadFiles: (files: readonly File[]) => void;
	children: ReactNode;
}) {
	const m = useMessages();
	const dragDepthRef = useRef(0);
	const [dragOver, setDragOver] = useState(false);

	// 미디어 화면 바깥(사이드바·배경)에 파일을 놓아도 브라우저가 파일을 직접 열지 못하게 막는다.
	useEffect(() => {
		const prevent = (event: globalThis.DragEvent) => {
			if (event.dataTransfer?.types && Array.from(event.dataTransfer.types).includes("Files")) {
				event.preventDefault();
			}
		};
		window.addEventListener("dragover", prevent);
		window.addEventListener("drop", prevent);
		return () => {
			window.removeEventListener("dragover", prevent);
			window.removeEventListener("drop", prevent);
		};
	}, []);

	const hasFiles = (event: DragEvent<HTMLDivElement>) => {
		const types = event.dataTransfer?.types;
		return Boolean(types && Array.from(types).includes("Files"));
	};

	const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
		if (!hasFiles(event)) return;
		event.preventDefault();
		if (disabled) return;
		dragDepthRef.current += 1;
		setDragOver(true);
	};

	const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
		if (!hasFiles(event)) return;
		event.preventDefault();
		if (!disabled && !dragOver) setDragOver(true);
	};

	const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
		if (!hasFiles(event)) return;
		dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
		if (dragDepthRef.current === 0) setDragOver(false);
	};

	const handleDrop = (event: DragEvent<HTMLDivElement>) => {
		event.preventDefault();
		dragDepthRef.current = 0;
		setDragOver(false);
		if (disabled) return;
		const dropped = event.dataTransfer?.files;
		if (dropped && dropped.length > 0) {
			onUploadFiles(Array.from(dropped));
		}
	};

	return (
		<section
			aria-label={m.media.dropHint}
			data-slot="media-drop-zone"
			data-drag-over={dragOver || undefined}
			onDragEnter={handleDragEnter}
			onDragOver={handleDragOver}
			onDragLeave={handleDragLeave}
			onDrop={handleDrop}
			className="relative flex h-full min-h-0 w-full flex-1 flex-col"
		>
			{children}
			{dragOver ? <FileDropOverlay label={m.media.dropHint} /> : null}
		</section>
	);
}

/** 휴지통 확인창의 문구. 폴더와 쓰는 곳이 있는 파일을 함께 보내면 두 결과를 모두 알린다. */
function trashCopy({ list, media }: Messages, state: MediaTrashConfirmState | null) {
	const useCount = state?.useCount ?? 0;
	if (state?.kind === "folder") return { title: list.trashFolderTitle, description: list.trashFolderNote };
	if (state?.kind === "mixed") {
		return {
			title: list.bulk.trashTitle(state.ids.length),
			description: useCount > 0 ? `${list.trashFolderNote} ${media.deleteUsedNote(useCount)}` : list.trashFolderNote,
		};
	}
	return { title: media.deleteUsedTitle, description: media.deleteUsedNote(useCount) };
}

/** 미디어 화면 대화상자 묶음(폴더 생성·이름 변경 / 이동 / 휴지통 확인). */
export function MediaDialogs({
	folders,
	pending,
	folderActions,
	moving,
	trashConfirm,
	onCloseMoveDialog,
	onSelectMoveFolder,
	onCloseTrashConfirm,
	onConfirmTrash,
}: {
	folders: readonly Folder[];
	pending: boolean;
	folderActions: FolderActions;
	moving: MoveRequest | null;
	trashConfirm: MediaTrashConfirmState | null;
	onCloseMoveDialog: () => void;
	onSelectMoveFolder: (folderId: string | null) => void;
	onCloseTrashConfirm: () => void;
	onConfirmTrash: () => void;
}) {
	const m = useMessages();
	return (
		<>
			<FolderDialog
				state={folderActions.dialog}
				pending={pending}
				serverError={folderActions.error}
				onClose={folderActions.closeDialog}
				onSubmit={folderActions.submit}
				onClearError={folderActions.clearError}
			/>
			<MoveFolderDialog
				folders={folders}
				request={moving}
				pending={pending}
				onClose={onCloseMoveDialog}
				onSelect={onSelectMoveFolder}
			/>
			<FolderTrashConfirm
				open={trashConfirm !== null}
				{...trashCopy(m, trashConfirm)}
				onClose={onCloseTrashConfirm}
				onConfirm={onConfirmTrash}
			/>
		</>
	);
}
