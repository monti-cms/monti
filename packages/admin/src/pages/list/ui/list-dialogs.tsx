import { Button, ConfirmDialog, Dialog, Field, Icon, Input } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderRoot } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FOLDER_TREE_OFFSET, flattenFolderTree } from "../model/rows.ts";

export interface FolderDialogState {
	mode: "create" | "rename";
	folder?: Folder;
}

export interface FolderDialogProps {
	state: FolderDialogState | null;
	pending: boolean;
	serverError: string | null;
	onClose: () => void;
	onSubmit: (name: string) => void;
}

/** 새 폴더 생성 · 폴더 이름 변경 대화상자. 공백 입력을 차단하고 중복 오류 시 열린 채 유지한다. */
export function FolderDialog({ state, pending, serverError, onClose, onSubmit }: FolderDialogProps) {
	const m = useMessages();
	const [name, setName] = useState("");
	const [clientError, setClientError] = useState<string | null>(null);

	useEffect(() => {
		if (state === null) return;
		setName(state.mode === "rename" ? (state.folder?.name ?? "") : "");
		setClientError(null);
	}, [state]);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (pending) return;
		const trimmed = name.trim();
		if (trimmed.length === 0) {
			setClientError(m.list.folderEmptyError);
			return;
		}
		setClientError(null);
		onSubmit(trimmed);
	};

	const isRename = state?.mode === "rename";
	const error = clientError ?? serverError;

	return (
		<Dialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open && !pending) onClose();
			}}
			title={isRename ? m.list.renameFolderTitle : m.list.newFolderTitle}
			actions={
				<>
					<Button variant="quiet" disabled={pending} onClick={onClose}>
						{m.cancel}
					</Button>
					<Button type="submit" form="list-folder-form" variant="primary" disabled={pending} loading={pending}>
						{isRename ? m.list.folderSave : m.list.folderCreate}
					</Button>
				</>
			}
		>
			<form id="list-folder-form" onSubmit={handleSubmit}>
				<Field label={m.list.folderName} error={error ?? undefined}>
					<Input
						size="lg"
						value={name}
						onChange={(event) => {
							setName(event.target.value);
							if (clientError) setClientError(null);
						}}
						placeholder={m.list.folderNamePlaceholder}
						disabled={pending}
						autoFocus
					/>
				</Field>
			</form>
		</Dialog>
	);
}

export interface MoveFolderDialogProps {
	open: boolean;
	folders: readonly Folder[];
	currentFolderId: string | null;
	/** 선택할 수 없는 폴더 id 집합(폴더 이동 시 자기 자신 및 하위 폴더). */
	disabledFolderIds?: ReadonlySet<string>;
	pending: boolean;
	onClose: () => void;
	onSelect: (folderId: string | null) => void;
}

/** 단건 글 · 폴더의 이동 대상 선택 대화상자. */
export function MoveFolderDialog({
	open,
	folders,
	currentFolderId,
	disabledFolderIds,
	pending,
	onClose,
	onSelect,
}: MoveFolderDialogProps) {
	const m = useMessages();
	const orderedFolders = flattenFolderTree(folders);
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && !pending) onClose();
			}}
			title={m.list.bulk.move}
			actions={
				<Button variant="quiet" disabled={pending} onClick={onClose}>
					{m.cancel}
				</Button>
			}
		>
			<div className="flex flex-col gap-1">
				<Button variant="quiet" disabled={pending || currentFolderId === null} onClick={() => onSelect(null)}>
					<Icon icon={FolderRoot} size="sm" />
					{m.list.folderRoot}
				</Button>
				{orderedFolders.map(({ folder, depth }) => {
					const offset = FOLDER_TREE_OFFSET[Math.min(depth, FOLDER_TREE_OFFSET.length - 1)] ?? "";
					const isDisabled = pending || currentFolderId === folder.id || Boolean(disabledFolderIds?.has(folder.id));
					return (
						<div key={folder.id} className={depth > 0 ? `${offset} border-divider border-s ps-2` : undefined}>
							<Button variant="quiet" disabled={isDisabled} onClick={() => onSelect(folder.id)}>
								<Icon icon={FolderIcon} size="sm" />
								{folder.name}
							</Button>
						</div>
					);
				})}
			</div>
		</Dialog>
	);
}

export interface TrashConfirmState {
	kind: "entry" | "entries" | "folder";
	ids: string[];
	title?: string;
}

export interface TrashConfirmDialogProps {
	state: TrashConfirmState | null;
	onClose: () => void;
	onConfirm: () => void;
}

/** 발행본이 있는 글 또는 폴더를 휴지통으로 옮기기 전 확인 대화상자. */
export function TrashConfirmDialog({ state, onClose, onConfirm }: TrashConfirmDialogProps) {
	const m = useMessages();
	const isFolder = state?.kind === "folder";
	return (
		<ConfirmDialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={isFolder ? m.list.trashFolderTitle : m.list.trashPublishedTitle}
			description={isFolder ? m.list.trashFolderNote : m.list.trashPublishedNote}
			confirmLabel={m.list.toTrash}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}
