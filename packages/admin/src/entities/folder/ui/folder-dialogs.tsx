import { Button, Dialog, Field, Icon, Input, Menu, MenuItem, MenuSeparator, PopoverItem } from "@monti-cms/ui";
import { Check, ChevronDown, Folder as FolderIcon, FolderRoot } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { FOLDER_TREE_OFFSET, flattenFolderTree } from "../model/tree.ts";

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

/** 새 폴더 생성 · 폴더 이름 변경 공통 대화상자(글 목록 · 미디어 공용). */
export function FolderDialog({ state, pending, serverError, onClose, onSubmit }: FolderDialogProps) {
	const m = useMessages();
	const formId = useId();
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

	const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
		if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229)) {
			event.preventDefault();
		}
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
					<Button type="submit" form={formId} variant="primary" disabled={pending} loading={pending}>
						{isRename ? m.list.folderSave : m.list.folderCreate}
					</Button>
				</>
			}
		>
			<form id={formId} onSubmit={handleSubmit} onKeyDown={handleFormKeyDown}>
				<Field label={m.list.folderName} error={error ?? undefined}>
					<Input
						size="md"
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

export interface FolderTreeMenuItemsProps {
	folders: readonly Folder[];
	/** 체크 표시를 보여 줄 현재 폴더(`undefined`면 체크 열을 숨긴다). */
	selectedFolderId?: string | null;
	disabledFolderIds?: ReadonlySet<string>;
	onSelect: (folderId: string | null) => void;
}

/** `Menu` 안에서 최상위와 계층형 폴더 트리를 그려 주는 공용 항목 묶음. */
export function FolderTreeMenuItems({
	folders,
	selectedFolderId,
	disabledFolderIds,
	onSelect,
}: FolderTreeMenuItemsProps) {
	const m = useMessages();
	const orderedFolders = flattenFolderTree(folders);
	const showCheck = selectedFolderId !== undefined;
	return (
		<>
			<MenuItem onClick={() => onSelect(null)}>
				<span className="text-ink-soft">
					<Icon icon={FolderRoot} size="sm" />
				</span>
				<span className="flex-1">{m.list.folderRoot}</span>
				{showCheck ? (
					<span className="inline-flex w-4 shrink-0 justify-end">
						{selectedFolderId === null ? <Icon icon={Check} size="sm" /> : null}
					</span>
				) : null}
			</MenuItem>
			{orderedFolders.length > 0 ? <MenuSeparator /> : null}
			{orderedFolders.map(({ folder, depth, parentName }) => {
				const offset = FOLDER_TREE_OFFSET[Math.min(depth, FOLDER_TREE_OFFSET.length - 1)] ?? "";
				return (
					<MenuItem
						key={folder.id}
						disabled={Boolean(disabledFolderIds?.has(folder.id))}
						onClick={() => onSelect(folder.id)}
					>
						<span
							className={`flex min-w-0 flex-1 items-center gap-2 ${
								depth > 0 ? `${offset} border-line-soft border-s ps-2.5` : ""
							}`}
						>
							<span className="shrink-0 text-ink-soft">
								<Icon icon={FolderIcon} size="sm" />
							</span>
							<span className="max-w-52 truncate" title={folder.name}>
								{folder.name}
							</span>
							{depth >= FOLDER_TREE_OFFSET.length && parentName ? (
								<span className="max-w-24 shrink-0 truncate text-ink-soft text-type-caption" title={parentName}>
									{parentName}
								</span>
							) : null}
						</span>
						{showCheck ? (
							<span className="inline-flex w-4 shrink-0 justify-end">
								{folder.id === selectedFolderId ? <Icon icon={Check} size="sm" /> : null}
							</span>
						) : null}
					</MenuItem>
				);
			})}
		</>
	);
}

export function BulkMoveFolderMenu({
	folders,
	pending,
	onSelect,
}: {
	folders: readonly Folder[];
	pending: boolean;
	onSelect: (folderId: string | null) => void;
}) {
	const m = useMessages();
	return (
		<Menu
			trigger={
				<Button variant="quiet" size="md" disabled={pending}>
					<span>{m.list.bulk.move}</span>
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<FolderTreeMenuItems folders={folders} onSelect={onSelect} />
		</Menu>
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

/** 단건 항목 · 폴더의 이동 대상 선택 공통 대화상자. */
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
			<div className="flex flex-col gap-0.5">
				<PopoverItem disabled={pending || currentFolderId === null} onClick={() => onSelect(null)}>
					<span className="shrink-0 text-ink-soft">
						<Icon icon={FolderRoot} size="sm" />
					</span>
					<span className="min-w-0 flex-1 truncate">{m.list.folderRoot}</span>
				</PopoverItem>
				{orderedFolders.map(({ folder, depth, parentName }) => {
					const offset = FOLDER_TREE_OFFSET[Math.min(depth, FOLDER_TREE_OFFSET.length - 1)] ?? "";
					const isDisabled = pending || currentFolderId === folder.id || Boolean(disabledFolderIds?.has(folder.id));
					return (
						<PopoverItem key={folder.id} disabled={isDisabled} onClick={() => onSelect(folder.id)}>
							<span
								className={`flex min-w-0 flex-1 items-center gap-2 ${
									depth > 0 ? `${offset} border-line-soft border-s ps-2.5` : ""
								}`}
							>
								<span className="shrink-0 text-ink-soft">
									<Icon icon={FolderIcon} size="sm" />
								</span>
								<span className="min-w-0 truncate" title={folder.name}>
									{folder.name}
								</span>
								{depth >= FOLDER_TREE_OFFSET.length && parentName ? (
									<span className="max-w-24 shrink-0 truncate text-ink-soft text-type-caption" title={parentName}>
										{parentName}
									</span>
								) : null}
							</span>
						</PopoverItem>
					);
				})}
			</div>
		</Dialog>
	);
}
